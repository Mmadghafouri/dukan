import { hashPassword } from "../modules/auth/password.js";
import { Cart } from "../modules/cart/cart.model.js";
import { Counter, Order } from "../modules/orders/order.model.js";
import { User } from "../modules/users/user.model.js";
import { seedCheckout } from "./checkout.js";
import { undoOrders } from "./undo-orders.js";

/**
 * Puts Sara back to the checkout seed for the end-to-end test (5.27): her orders are undone (the
 * stock, every ledger entry they wrote in any wallet, the codes they used), the counter is set so
 * her next order is SA-10482 again, her cart is emptied (the test's guest cart fills it) and she
 * gets `password`, so the test can sign in. Needs seedAccounts, seedCatalog and seedCheckout first.
 */
export async function resetSaraForE2e(password: string) {
  const user = (await User.findOne({ email: "sara.karimi@example.com" }).orFail())._id;

  await undoOrders([user]);

  // Back to 481, unless someone else's order already took a higher number.
  const last = await Order.findOne().sort({ number: -1 });
  const seq = Math.max(481, last ? Number(last.number.slice(3)) - 10000 : 0);
  await Counter.updateOne({ _id: "order" }, { $set: { seq } }, { upsert: true });

  await seedCheckout();
  await Cart.updateOne({ user }, { $pull: { items: { savedForLater: false } } });
  await User.updateOne({ _id: user }, { $set: { passwordHash: await hashPassword(password) } });
}
