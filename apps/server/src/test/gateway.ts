import type { Express } from "express";
import request from "supertest";
import { vi } from "vitest";
import { createPayment, getPayment, type GatewayPayment } from "../lib/mockgateway.js";

// For test files that call vi.mock("../../lib/mockgateway.js"): its functions are mocks there.

/** The next payment MockGateway starts gets `id`. */
export const mockPayment = (id: string) =>
  vi.mocked(createPayment).mockResolvedValue({ id, url: `https://mockgateway.com/pg/pay/${id}` });

/** The buyer returns from MockGateway, which reports `payment` (succeeded unless told). */
export function confirm(
  app: Express,
  cookie: string,
  payment: Partial<GatewayPayment> & Pick<GatewayPayment, "id">,
) {
  vi.mocked(getPayment).mockResolvedValueOnce({
    status: "succeeded",
    amount: 0,
    metadata: {},
    ...payment,
  });
  return request(app)
    .post("/api/payments/confirm")
    .set("Cookie", cookie)
    .send({ paymentIntentId: payment.id });
}
