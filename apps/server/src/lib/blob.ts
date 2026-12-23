import { put } from "@vercel/blob";
import { env } from "./env.js";
import { countUsage } from "./usage.js";

const SIGNATURES = [
  {
    type: "image/jpeg",
    ext: "jpg",
    test: (b: Buffer) => b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])),
  },
  {
    type: "image/png",
    ext: "png",
    test: (b: Buffer) => b.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")),
  },
  {
    type: "image/webp",
    ext: "webp",
    test: (b: Buffer) =>
      b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP",
  },
];

/** The image's real type from its first bytes (the Content-Type header can lie), or null. */
export const sniffImage = (data: Buffer) => SIGNATURES.find((s) => s.test(data)) ?? null;

export const blobConfigured = () => !!env.BLOB_READ_WRITE_TOKEN;

/** Stores a public image under `folder/` with a random suffix and returns its URL. */
export async function putImage(folder: string, data: Buffer, image: { type: string; ext: string }) {
  const blob = await put(`${folder}/image.${image.ext}`, data, {
    access: "public",
    addRandomSuffix: true,
    contentType: image.type,
    token: env.BLOB_READ_WRITE_TOKEN,
  });
  countUsage("blob", data.length);
  return blob.url;
}
