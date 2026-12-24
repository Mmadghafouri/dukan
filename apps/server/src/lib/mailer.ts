import nodemailer from "nodemailer";
import { env } from "./env.js";
import { countUsage } from "./usage.js";

const smtp = Boolean(env.SMTP_USER && env.SMTP_APP_PASSWORD);

// Without SMTP keys (dev, tests) messages are only built, never sent.
const transport = smtp
  ? nodemailer.createTransport({
      service: "gmail",
      auth: { user: env.SMTP_USER, pass: env.SMTP_APP_PASSWORD },
    })
  : nodemailer.createTransport({ jsonTransport: true });

export type Mail = { to: string; subject: string; html: string; text: string };

export async function sendMail(mail: Mail) {
  await transport.sendMail({
    from: `"Dukan" <${env.SMTP_USER || "hello@dukan.example"}>`,
    ...mail,
  });
  if (smtp) countUsage("email");
  if (!smtp && env.NODE_ENV === "development") {
    console.log(`[mail] to ${mail.to}: ${mail.subject}\n${mail.text}`);
  }
}
