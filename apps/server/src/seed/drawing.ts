// Width, height, top radius and bottom radius on a 400 × 500 tile; or the points of an outline.
const SHAPES = {
  phone: [120, 320, 28, 28],
  fold: [200, 290, 24, 24],
  tablet: [216, 350, 24, 24],
  laptop: [280, 190, 16, 16],
  headphones: [216, 250, 108, 36],
  earbuds: [160, 110, 55, 55],
  watch: [136, 220, 44, 44],
  band: [88, 220, 32, 32],
  speaker: [152, 300, 70, 70],
  bulb: [130, 230, 65, 40],
  box: [192, 270, 24, 24],
  charger: [130, 170, 24, 24],
  sleeve: [248, 200, 20, 20],
  shoe: [280, 130, 60, 28],
  bag: [210, 220, 20, 20],
  jar: [170, 180, 24, 24],
  bottle: [90, 270, 24, 24],
  mat: [260, 90, 24, 24],
  book: [168, 290, 10, 10],
  shirt: "152,90 248,90 320,141 286,199 262,180 262,410 138,410 138,180 114,199 80,141",
  coat: "154,65 246,65 328,117 318,435 261,435 261,213 231,435 169,435 139,213 139,435 82,435 72,117",
  dress: "172,65 228,65 240,176 292,435 108,435 160,176",
  jeans: "137,65 263,65 273,435 214,435 200,183 186,435 127,435",
} as const;
export type Shape = keyof typeof SHAPES;

/**
 * The flat drawing the design uses as a product picture, as an SVG data URL, so the demo catalog
 * needs no image storage.
 */
export function drawing(shape: Shape, hex: string) {
  const s = SHAPES[shape];
  let path: string;
  if (typeof s === "string") {
    path = `<polygon points="${s}" fill="${hex}"/>`;
  } else {
    const [w, h, top, bottom] = s;
    const x = (400 - w) / 2;
    const y = (500 - h) / 2;
    path =
      `<path d="M${x} ${y + top}a${top} ${top} 0 0 1 ${top} ${-top}h${w - 2 * top}` +
      `a${top} ${top} 0 0 1 ${top} ${top}v${h - top - bottom}` +
      `a${bottom} ${bottom} 0 0 1 ${-bottom} ${bottom}h${2 * bottom - w}` +
      `a${bottom} ${bottom} 0 0 1 ${-bottom} ${-bottom}z" fill="${hex}"/>`;
  }
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 500">` +
    `<rect width="400" height="500" fill="#F6F7F9"/>${path}</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
