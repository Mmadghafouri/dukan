import { put } from "@vercel/blob";
import request, { type Response } from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../app.js";
import { env } from "../../lib/env.js";
import { useTestDb } from "../../test/db.js";

vi.mock("@vercel/blob", () => ({
  put: vi.fn(async (path: string) => ({
    url: `https://store.public.blob.vercel-storage.com/${path}`,
  })),
}));
const stored = vi.mocked(put);

useTestDb();
const app = createApp();

beforeEach(() => {
  stored.mockClear();
});

function cookies(res: Response) {
  const set = res.headers["set-cookie"] as unknown as string[] | undefined;
  return (set ?? []).map((c) => c.split(";")[0]).join("; ");
}

let n = 0;
async function signUp() {
  const res = await request(app)
    .post("/api/auth/signup")
    .send({ name: "Sara", email: `up${++n}@example.com`, password: "correct horse battery" });
  return cookies(res);
}

const png = Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), Buffer.alloc(32)]);
const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(32)]);
const webp = Buffer.concat([
  Buffer.from("RIFF"),
  Buffer.alloc(4),
  Buffer.from("WEBP"),
  Buffer.alloc(16),
]);

const upload = (path: string, cookie: string, body: Buffer, type = "image/png") =>
  request(app).post(path).set("Cookie", cookie).set("Content-Type", type).send(body);

describe("upload limit", () => {
  it("allows 30 uploads an hour per IP, avatars included", async () => {
    const cookie = await signUp();
    for (let i = 0; i < 29; i++)
      expect((await upload("/api/uploads", cookie, png)).status).toBe(201);
    expect((await upload("/api/me/avatar", cookie, png)).status).toBe(200);
    expect((await upload("/api/uploads", cookie, png)).status).toBe(429);
  });
});

describe("POST /api/me/avatar", () => {
  it("uploads the avatar and saves its URL on the user", async () => {
    const cookie = await signUp();
    const res = await upload("/api/me/avatar", cookie, jpeg, "image/jpeg");
    expect(res.status).toBe(200);
    expect(res.body.user.avatarUrl).toMatch(
      /^https:\/\/store\.public\.blob\.vercel-storage\.com\/avatars\/\w+\/image\.jpg$/,
    );
    const me = await request(app).get("/api/me").set("Cookie", cookie);
    expect(me.body.user.avatarUrl).toBe(res.body.user.avatarUrl);
    expect(stored.mock.lastCall![2]).toMatchObject({
      access: "public",
      addRandomSuffix: true,
      contentType: "image/jpeg",
    });
  });

  it("is 401 when signed out", async () => {
    expect((await upload("/api/me/avatar", "", png)).status).toBe(401);
  });
});

describe("POST /api/uploads", () => {
  it("stores PNG and WebP images and returns their URL", async () => {
    const cookie = await signUp();
    for (const [body, ext] of [
      [png, "png"],
      [webp, "webp"],
    ] as const) {
      const res = await upload("/api/uploads", cookie, body, `image/${ext}`);
      expect(res.status).toBe(201);
      expect(res.body.url).toMatch(new RegExp(`/uploads/\\w+/image\\.${ext}$`));
    }
  });

  it("goes by the file's bytes, not its declared type", async () => {
    const cookie = await signUp();
    const res = await upload(
      "/api/uploads",
      cookie,
      Buffer.from("<svg onload=alert(1)>"),
      "image/png",
    );
    expect(res.status).toBe(415);
    expect(stored).not.toHaveBeenCalled();
  });

  it("refuses an empty body, a non-image type and an image over 5 MB", async () => {
    const cookie = await signUp();
    expect((await upload("/api/uploads", cookie, Buffer.alloc(0))).status).toBe(400);
    expect((await upload("/api/uploads", cookie, png, "text/plain")).status).toBe(400);
    const huge = Buffer.concat([png, Buffer.alloc(5 * 1024 * 1024)]);
    const res = await upload("/api/uploads", cookie, huge);
    expect(res.status).toBe(413);
  });

  it("answers 503 when Blob is not set up", async () => {
    const cookie = await signUp();
    const token = env.BLOB_READ_WRITE_TOKEN;
    env.BLOB_READ_WRITE_TOKEN = undefined;
    const res = await upload("/api/uploads", cookie, png);
    env.BLOB_READ_WRITE_TOKEN = token;
    expect(res.status).toBe(503);
  });
});
