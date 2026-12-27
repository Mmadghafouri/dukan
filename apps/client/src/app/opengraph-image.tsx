import { ImageResponse } from "next/og";
import { LOGO_DATA_URL } from "@/lib/logo-svg";

export const alt = "Dukan: new and used from many sellers";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const TAGLINE = "New and used, from many sellers";

/** The site's font, Plus Jakarta Sans 400 and 800, only these letters; none when Google Fonts can't be reached. */
async function siteFonts() {
  try {
    // With no browser user agent, Google answers with TrueType files, which ImageResponse reads;
    // one @font-face per weight, in the order asked.
    const text = encodeURIComponent(`Dukan${TAGLINE}`);
    const css = await fetch(
      `https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;800&text=${text}`,
    ).then((res) => res.text());
    const urls = [...css.matchAll(/src: url\((.+?)\) format/g)].map((m) => m[1]!);
    if (urls.length !== 2) return [];
    const [regular, bold] = await Promise.all(
      urls.map((url) => fetch(url).then((res) => res.arrayBuffer())),
    );
    return [
      { name: "Jakarta", data: regular!, weight: 400 as const },
      { name: "Jakarta", data: bold!, weight: 800 as const },
    ];
  } catch {
    return [];
  }
}

/** The picture shown when a link to the site is shared. */
export default async function OpengraphImage() {
  const fonts = await siteFonts();
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 36,
        background: "#f6f7f9",
        color: "#0f1115",
        fontFamily: "Jakarta",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse draws plain <img> */}
        <img src={LOGO_DATA_URL} width={190} height={190} alt="" />
        <div
          style={{
            fontSize: 150,
            fontWeight: 800,
            letterSpacing: "-0.04em",
          }}
        >
          Dukan
        </div>
      </div>
      <div style={{ fontSize: 44, color: "#4b5563" }}>{TAGLINE}</div>
    </div>,
    { ...size, fonts },
  );
}
