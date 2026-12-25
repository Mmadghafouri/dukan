import { afterEach, describe, expect, it, vi } from "vitest";
import { env } from "./env.js";
import { createPayment, getPayment } from "./mockgateway.js";

const answer = (status: number, body: object) =>
  vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify(body), { status }));

afterEach(() => vi.restoreAllMocks());

describe("MockGateway client", () => {
  it("starts a payment with the key and returns its id and payment page", async () => {
    const fetch = answer(200, {
      id: "pi_1",
      status: "requires_payment_method",
      next_action: { redirect_to_url: { url: "https://mockgateway.com/pg/pay/abc" } },
    });
    const payment = await createPayment(500, { purpose: "deposit" }, "http://x/back");
    expect(payment).toEqual({ id: "pi_1", url: "https://mockgateway.com/pg/pay/abc" });
    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe("https://mockgateway.com/api/base/stripe-test/v1/payment_intents");
    expect(init?.headers).toMatchObject({ Authorization: "Bearer sk_test_unused" });
    expect(JSON.parse(init!.body as string)).toEqual({
      amount: 500,
      currency: "usd",
      metadata: { purpose: "deposit" },
      return_url: "http://x/back",
    });
  });

  it("looks a payment up, with null for one that doesn't exist", async () => {
    answer(200, { id: "pi_1", status: "succeeded", amount: 500, metadata: {} });
    expect(await getPayment("pi_1")).toMatchObject({ status: "succeeded" });
    answer(404, { error: { code: "resource_missing" } });
    expect(await getPayment("pi_none")).toBeNull();
  });

  it("throws when MockGateway fails or sends no payment page", async () => {
    answer(500, { message: "down" });
    await expect(getPayment("pi_1")).rejects.toThrow("MockGateway answered 500");
    answer(200, { id: "pi_1" });
    await expect(createPayment(500, {}, "http://x")).rejects.toThrow("no payment page");
    answer(404, { message: "No matching endpoint" });
    await expect(createPayment(500, {}, "http://x")).rejects.toThrow('no gateway "stripe-test"');
  });

  it("answers 503 payments_off when it is not set up", async () => {
    const key = env.MOCKGATEWAY_API_KEY;
    env.MOCKGATEWAY_API_KEY = undefined;
    try {
      await expect(getPayment("pi_1")).rejects.toMatchObject({ status: 503, code: "payments_off" });
    } finally {
      env.MOCKGATEWAY_API_KEY = key;
    }
  });
});
