import { expect, test } from "vitest";
import { parseDevice } from "./device";

test("names the browser and system, though most browsers also claim to be Chrome or Safari", () => {
  const chrome = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0";
  expect(parseDevice(`${chrome} Safari/537.36`)).toEqual({
    browser: "Chrome",
    system: "Windows",
    mobile: false,
  });
  expect(parseDevice(`${chrome} Safari/537.36 Edg/140.0`).browser).toBe("Edge");
  const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Safari/604.1";
  expect(parseDevice(iphone)).toEqual({ browser: "Safari", system: "iPhone", mobile: true });
  expect(parseDevice("node")).toEqual({ browser: undefined, system: undefined, mobile: false });
});
