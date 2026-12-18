import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scryptAsync = promisify(scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

/** Stored as `salt:hash`, both hex. */
export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const hash = await scryptAsync(password, salt, 64);
  return `${salt.toString("hex")}:${hash.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string) {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const actual = await scryptAsync(password, Buffer.from(salt, "hex"), 64);
  return timingSafeEqual(actual, Buffer.from(hash, "hex"));
}

// shortcut: a short list of the most common 8+ character passwords; swap in a full list
// (for example the 10k most common) if weak passwords get through.
const COMMON = new Set([
  "password",
  "password1",
  "password12",
  "password123",
  "passw0rd",
  "p@ssw0rd",
  "12345678",
  "123456789",
  "1234567890",
  "0123456789",
  "87654321",
  "11111111",
  "00000000",
  "88888888",
  "12341234",
  "11223344",
  "123123123",
  "qwerty123",
  "qwerty12",
  "qwertyui",
  "qwertyuiop",
  "1q2w3e4r",
  "1qaz2wsx",
  "zaq12wsx",
  "q1w2e3r4",
  "1234qwer",
  "qwer1234",
  "123qweasd",
  "qweasdzxc",
  "asdfghjk",
  "asdfasdf",
  "abcd1234",
  "abc12345",
  "iloveyou",
  "iloveyou1",
  "sunshine",
  "princess",
  "football",
  "baseball",
  "welcome1",
  "welcome123",
  "superman",
  "trustno1",
  "starwars",
  "letmein1",
  "admin123",
  "administrator",
  "changeme",
  "whatever",
  "computer",
  "internet",
  "jennifer",
  "michael1",
  "jordan23",
  "liverpool",
  "chocolate",
  "butterfly",
  "pokemon1",
  "samsung1",
  "mustang1",
  "freedom1",
  "shadow12",
  "master12",
  "monkey12",
  "dragon12",
  "lovely12",
  "aa123456",
  "a1234567",
  "qazwsxedc",
  "1q2w3e4r5t",
  "access14",
  "baseball1",
  "football1",
  "princess1",
  "sunshine1",
  "superman1",
  "iloveyou2",
]);

export const isCommonPassword = (password: string) => COMMON.has(password.toLowerCase());
