import { Types } from "mongoose";
import type { GatewayPayment } from "../../lib/mockgateway.js";
import { post } from "./ledger.js";
import { notify } from "../notifications/notify.js";

/**
 * Credits a succeeded deposit payment to its user's wallet. A repeat of the same payment (the
 * buyer reloads the return page) hits the one-deposit-per-payment index and changes nothing.
 */
export async function creditDeposit(intent: GatewayPayment) {
  const owner = new Types.ObjectId(intent.metadata.userId);
  try {
    await post([
      {
        wallet: { kind: "user", owner },
        type: "deposit",
        amountCents: intent.amount,
        ref: { kind: "payment", id: intent.id },
      },
    ]);
  } catch (err) {
    if ((err as { code?: number }).code !== 11000) throw err;
    return; // already credited
  }
  await notify(owner, "deposit_added", { amountCents: intent.amount });
}
