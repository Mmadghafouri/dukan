// First match wins: Edge, Opera and Samsung also say "Chrome", and Chrome also says "Safari"
const browsers: [RegExp, string][] = [
  [/Edg(e|A|iOS)?\//, "Edge"],
  [/OPR\//, "Opera"],
  [/SamsungBrowser\//, "Samsung Internet"],
  [/Firefox\/|FxiOS\//, "Firefox"],
  [/Chrome\/|CriOS\//, "Chrome"],
  [/Safari\//, "Safari"],
];
const systems: [RegExp, string][] = [
  [/iPhone/, "iPhone"],
  [/iPad/, "iPad"],
  [/Android/, "Android"],
  [/Windows/, "Windows"],
  [/Mac OS X/, "Mac"],
  [/CrOS/, "ChromeOS"],
  [/Linux/, "Linux"],
];

const find = (list: [RegExp, string][], ua: string) => list.find(([re]) => re.test(ua))?.[1];

/** A user agent as a browser and a system; either is undefined when not recognised. */
export function parseDevice(ua: string) {
  return {
    browser: find(browsers, ua),
    system: find(systems, ua),
    mobile: /iPhone|iPad|Android/.test(ua),
  };
}
