import { ImageResponse } from "next/og";
import { LOGO_DATA_URL } from "@/lib/logo-svg";

export const size = { width: 32, height: 32 };
export const contentType = "image/png";

/** The browser tab icon: the shop sign. */
export default function Icon() {
  // eslint-disable-next-line @next/next/no-img-element -- ImageResponse draws plain <img>
  return new ImageResponse(<img src={LOGO_DATA_URL} width={32} height={32} alt="" />, size);
}
