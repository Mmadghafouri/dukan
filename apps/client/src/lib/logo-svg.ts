// The shop-sign mark, on a 48 × 48 grid: a red sign hanging from a black bracket, with a white "d"
// drawn as shapes (so the icon files look the same without the site's font). `Logo` draws these
// shapes in the page; the icon and link-preview images draw `LOGO_SVG`.
export const MARK = {
  bracket: "M5 3V13M5 5H43",
  chains: "M14 5V16M34 5V16",
  sign: { x: 8, y: 15, width: 32, height: 30, rx: 7 },
  bowl: { cx: 22, cy: 34, r: 5.6 },
  stem: "M29.4 22V40",
};

const INK = "#0f1115";
const BRAND = "#e5243b";

export const LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" fill="none">\
<path d="${MARK.bracket}" stroke="${INK}" stroke-width="3.2" stroke-linecap="round"/>\
<path d="${MARK.chains}" stroke="${INK}" stroke-width="2"/>\
<rect x="${MARK.sign.x}" y="${MARK.sign.y}" width="${MARK.sign.width}" height="${MARK.sign.height}" rx="${MARK.sign.rx}" fill="${BRAND}"/>\
<circle cx="${MARK.bowl.cx}" cy="${MARK.bowl.cy}" r="${MARK.bowl.r}" stroke="#fff" stroke-width="3.6"/>\
<path d="${MARK.stem}" stroke="#fff" stroke-width="3.6" stroke-linecap="round"/></svg>`;

/** `LOGO_SVG` as an image URL, for `<img>` in `ImageResponse`. */
export const LOGO_DATA_URL = `data:image/svg+xml;base64,${btoa(LOGO_SVG)}`;
