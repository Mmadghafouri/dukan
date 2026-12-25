import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  MONGODB_URI: z.string().startsWith("mongodb", "must be a MongoDB connection string"),
  // Signs the access cookie. Any random string of 32+ characters.
  AUTH_SECRET: z.string().min(32, "must be at least 32 characters"),
  // Gmail account and its app password. Without them, emails are printed to the console.
  SMTP_USER: z.union([z.literal(""), z.email()]).optional(),
  SMTP_APP_PASSWORD: z.string().optional(),
  // The site's public address (the client, which proxies /api); Google redirects back to it.
  APP_URL: z.url().default("http://localhost:3000"),
  // Google sign-in. Without them, the Google button sends users back with google_off.
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  // Telegram sign-in. Without the token, POST /api/auth/telegram answers 503.
  TELEGRAM_BOT_TOKEN: z.string().optional(),
  // Vercel Blob for images. Without it, uploads answer 503.
  BLOB_READ_WRITE_TOKEN: z.string().optional(),
  // MockGateway (test payments). Without them, deposits and card payments answer 503.
  MOCKGATEWAY_SLUG: z.string().optional(),
  MOCKGATEWAY_API_KEY: z.string().optional(),
  // Pusher Channels. Without them, nothing is pushed live and /api/realtime/auth answers 503.
  PUSHER_APP_ID: z.string().optional(),
  PUSHER_KEY: z.string().optional(),
  PUSHER_SECRET: z.string().optional(),
  PUSHER_CLUSTER: z.string().optional(),
  // Upstash QStash runs the auto-processing jobs. Without a token (or QSTASH_DEV), nothing advances
  // on its own. QSTASH_DEV=true uses the local QStash server instead (development only).
  QSTASH_URL: z.url().optional(),
  QSTASH_TOKEN: z.string().optional(),
  QSTASH_CURRENT_SIGNING_KEY: z.string().optional(),
  QSTASH_NEXT_SIGNING_KEY: z.string().optional(),
  QSTASH_DEV: z
    .enum(["true", "1", "false", "0", ""])
    .optional()
    .transform((v) => v === "true" || v === "1"),
  // DeepL translates what sellers and admins write. Without it, text stays in the language it
  // was written in (pages fall back to English, else that language).
  DEEPL_API_KEY: z.string().optional(),
  // The server's own public address, which QStash calls back (not the client's).
  SERVER_URL: z.url().default("http://localhost:4000"),
  // The Owner admin the seed script creates. Only the seed script needs them.
  OWNER_EMAIL: z.union([z.literal(""), z.email()]).optional(),
  OWNER_PASSWORD: z
    .union([z.literal(""), z.string().min(8, "must be at least 8 characters")])
    .optional(),
  OWNER_NAME: z.string().optional(),
  // Only for `pnpm e2e:reset`, which gives Sara this password; the client's checkout test sets it.
  E2E_SARA_PASSWORD: z
    .union([z.literal(""), z.string().min(8, "must be at least 8 characters")])
    .optional(),
});

const result = schema
  .refine((e) => e.NODE_ENV !== "production" || (e.SMTP_USER && e.SMTP_APP_PASSWORD), {
    message: "SMTP_USER and SMTP_APP_PASSWORD are required in production",
  })
  .safeParse(process.env);

if (!result.success) {
  console.error(`Invalid environment variables:\n${z.prettifyError(result.error)}`);
  process.exit(1);
}

export const env = result.data;
