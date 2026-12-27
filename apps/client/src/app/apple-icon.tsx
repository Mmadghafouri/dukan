import { ImageResponse } from "next/og";
import { LOGO_DATA_URL } from "@/lib/logo-svg";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** The phone home-screen icon: the shop sign on the page grey (iOS rounds the corners). */
export default function AppleIcon() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#f6f7f9",
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse draws plain <img> */}
      <img src={LOGO_DATA_URL} width={132} height={132} alt="" />
    </div>,
    size,
  );
}
