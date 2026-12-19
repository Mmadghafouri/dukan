import mongoose from "mongoose";
import { afterEach, expect, it, vi } from "vitest";
import { connectDb } from "./db.js";

afterEach(() => vi.restoreAllMocks());

it("tries again when the connection drops, and gives up after three failures", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const connect = vi.spyOn(mongoose, "connect").mockRejectedValueOnce(new Error("dropped"));
  connect.mockResolvedValueOnce(mongoose);
  await connectDb("mongodb://test");
  expect(connect).toHaveBeenCalledTimes(2);

  connect.mockReset().mockRejectedValue(new Error("still down"));
  await expect(connectDb("mongodb://test")).rejects.toThrow("still down");
  expect(connect).toHaveBeenCalledTimes(3);
});
