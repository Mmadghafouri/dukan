import mongoose, { type ClientSession, type Types } from "mongoose";
import { Address } from "../modules/addresses/address.model.js";
import { EmailCode } from "../modules/auth/email-code.model.js";
import { Session } from "../modules/auth/session.model.js";
import { Cart } from "../modules/cart/cart.model.js";
import { release } from "../modules/checkout/reservation.js";
import { Reservation } from "../modules/checkout/reservation.model.js";
import { List } from "../modules/lists/list.model.js";
import { Notification } from "../modules/notifications/notification.model.js";
import { Answer, Question } from "../modules/questions/question.model.js";
import { tally } from "../modules/reviews/ratings.js";
import { Review } from "../modules/reviews/review.model.js";
import { Visit } from "../modules/visits/visits.js";
import { Report, Vote } from "../modules/votes/vote.model.js";
import { AdminRequest } from "../modules/requests/admin-request.model.js";
import { SellerRequest } from "../modules/requests/seller-request.model.js";
import { Offer } from "../modules/stores/offer.model.js";
import { Store } from "../modules/stores/store.model.js";
import { User } from "../modules/users/user.model.js";
import { LedgerEntry } from "../modules/wallets/ledger.model.js";
import { rebuild } from "../modules/wallets/ledger.js";
import { Wallet } from "../modules/wallets/wallet.model.js";
import { seedDemoAccounts } from "../seed/accounts.js";
import { seedCatalog } from "../seed/catalog.js";
import { seedCheckout } from "../seed/checkout.js";
import { seedEngagement } from "../seed/engagement.js";
import { seedKarimiSales } from "../seed/karimi.js";
import { seedActivity } from "../seed/activity.js";
import { undoOrders } from "../seed/undo-orders.js";

const INACTIVE_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Takes the users' votes and reviews out of the counts they added to, then deletes what they
 * wrote or saved: reviews, questions, answers, votes, reports, lists and visits. Answers to their
 * questions and replies to their answers go with them, with the votes and reports on all of these.
 */
async function forgetEngagement(users: Types.ObjectId[], session: ClientSession) {
  const byUser = { user: { $in: users } };
  const options = { session, timestamps: false };
  for (const vote of await Vote.find(byUser).session(session)) {
    const $inc = { [vote.value === 1 ? "likes" : "dislikes"]: -1 };
    if (vote.kind === "review") await Review.updateOne({ _id: vote.target }, { $inc }, options);
    if (vote.kind === "question") await Question.updateOne({ _id: vote.target }, { $inc }, options);
    if (vote.kind === "answer") await Answer.updateOne({ _id: vote.target }, { $inc }, options);
  }
  const reviews = await Review.find(byUser).session(session);
  for (const review of reviews) if (!review.hidden) await tally(review, -1, session);

  const questions = await Question.find(byUser).session(session).distinct("_id");
  const answers = await Answer.find({ $or: [byUser, { question: { $in: questions } }] })
    .session(session)
    .distinct("_id");
  const replies = await Answer.find({ parent: { $in: answers } })
    .session(session)
    .distinct("_id");
  const gone = [...reviews.map((r) => r._id), ...questions, ...answers, ...replies];
  for (const m of [Vote, Report]) {
    await (m as typeof Vote).deleteMany({ $or: [byUser, { target: { $in: gone } }] }, { session });
  }
  await Review.deleteMany(byUser, { session });
  await Question.deleteMany({ _id: { $in: questions } }, { session });
  await Answer.deleteMany({ _id: { $in: [...answers, ...replies] } }, { session });
  await List.deleteMany(byUser, { session });
  await Visit.deleteMany(byUser, { session });
}

/**
 * Deletes a visitor with everything they own, in one transaction: their store, its offers (also
 * out of other carts) and its wallet, their own wallet, both wallets' ledger entries, cart,
 * addresses, notifications, sessions, codes and requests, and what they wrote or saved (reviews,
 * questions, answers, votes, reports, lists, visits). Orders they placed stay for the sellers
 * who sent them, and their store's packages stay in other buyers' orders with their snapshots
 * (decided by the owner, 23 Dec 2026).
 */
async function deleteVisitor(user: Types.ObjectId, email?: string | null) {
  for (const hold of await Reservation.find({ user, status: "held" })) await release(hold.ref);
  await mongoose.connection.transaction(async (session) => {
    const store = await Store.findOne({ owner: user }).session(session);
    const wallets: { kind: "user" | "seller"; owner: Types.ObjectId }[] = [
      { kind: "user", owner: user },
    ];
    if (store) {
      const offers = await Offer.find({ store: store._id }).session(session).distinct("_id");
      await Cart.updateMany(
        { "items.offer": { $in: offers } },
        { $pull: { items: { offer: { $in: offers } } } },
        { session },
      );
      await Offer.deleteMany({ store: store._id }, { session });
      await store.deleteOne({ session });
      wallets.push({ kind: "seller", owner: store._id });
    }
    const walletIds = await Wallet.find({ $or: wallets }).session(session).distinct("_id");
    await LedgerEntry.deleteMany({ wallet: { $in: walletIds } }, { session });
    await Wallet.deleteMany({ _id: { $in: walletIds } }, { session });
    for (const m of [Cart, Address, Notification, SellerRequest, AdminRequest, Reservation]) {
      await (m as typeof Cart).deleteMany({ user }, { session });
    }
    await forgetEngagement([user], session);
    await Session.deleteMany({ userId: user }, { session });
    if (email) await EmailCode.deleteMany({ email }, { session });
    await User.deleteOne({ _id: user }, { session });
  });
}

/**
 * The nightly demo reset (PRD, demo; QStash schedule at 03:00 UTC). Each step is safe to run
 * again, so a reset that fails half way is finished by the next one. Admin settings stay.
 * 1. The seeded accounts' orders are undone everywhere (since the last reset: the reset deletes
 *    them every night), with their notifications, requests, reviews, questions, votes and lists.
 * 2. Visitors with no activity for 7 days are deleted with everything they own.
 * 3. The demo accounts, the seeded catalog (offers' stock and prices), Sara's wallet, cart and
 *    addresses, the seeded reviews and questions, and Karimi Tech's sales and the marketplace's orders, reviews and questions go back to the seed.
 * 4. The platform's revenue is rebuilt from the ledger entries that remain.
 */
export async function demoReset(now = new Date()) {
  const seeded = await User.find({ isSeed: true }).distinct("_id");
  const deletedOrders = await undoOrders(seeded);
  for (const m of [Notification, SellerRequest, AdminRequest]) {
    await (m as typeof Notification).deleteMany({ user: { $in: seeded } });
  }
  await mongoose.connection.transaction((session) => forgetEngagement(seeded, session));

  const cutoff = new Date(now.getTime() - INACTIVE_MS);
  const visitors = await User.find(
    {
      isSeed: { $ne: true },
      $or: [
        { lastActiveAt: { $lt: cutoff } },
        { lastActiveAt: { $exists: false }, createdAt: { $lt: cutoff } },
      ],
    },
    { email: 1 },
  ).lean();
  for (const v of visitors) await deleteVisitor(v._id, v.email);

  await seedDemoAccounts();
  await seedCatalog();
  await seedCheckout();
  await seedEngagement();
  await seedKarimiSales();
  await seedActivity();

  const platform = await Wallet.findOne({ kind: "platform" });
  if (platform) await Wallet.updateOne({ _id: platform._id }, await rebuild(platform._id));

  return { deletedOrders, deletedVisitors: visitors.length };
}
