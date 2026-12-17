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
