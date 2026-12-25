import { hashPassword } from "../modules/auth/password.js";
import { User } from "../modules/users/user.model.js";

// The demo accounts. example.com is reserved, so no code email can reach a real inbox.
// They have no password: visitors look at their data, they do not sign in as them.
const DEMO = [
  { name: "Sara Karimi", email: "sara.karimi@example.com", roles: ["user", "seller"] }, // Karimi Tech
  { name: "Omar Haddad", email: "techhaus@example.com", roles: ["user", "seller"] },
  { name: "Lana Aziz", email: "secondlife@example.com", roles: ["user", "seller"] },
  { name: "Karwan Ali", email: "mobilehub@example.com", roles: ["user", "seller"] },
  // Buyers behind the product page's reviews and questions (seed/engagement.ts)
  { name: "Omar Rahimi", email: "omar.rahimi@example.com", roles: ["user"] },
  { name: "Lena Mansour", email: "lena.mansour@example.com", roles: ["user"] },
  { name: "Ali Hassan", email: "ali.hassan@example.com", roles: ["user"] },
  { name: "Daniel Petros", email: "daniel.petros@example.com", roles: ["user"] },
  // More buyers behind the marketplace's orders, reviews and questions (seed/activity.ts)
  { name: "Zahra Ahmed", email: "zahra.ahmed@example.com", roles: ["user"] },
  { name: "Karzan Mahmoud", email: "karzan.mahmoud@example.com", roles: ["user"] },
  { name: "Noor Saleh", email: "noor.saleh@example.com", roles: ["user"] },
  { name: "Hassan Jaber", email: "hassan.jaber@example.com", roles: ["user"] },
  { name: "Rozhin Kareem", email: "rozhin.kareem@example.com", roles: ["user"] },
  { name: "Yusuf Kamal", email: "yusuf.kamal@example.com", roles: ["user"] },
  { name: "Shilan Omer", email: "shilan.omer@example.com", roles: ["user"] },
  { name: "Mustafa Adel", email: "mustafa.adel@example.com", roles: ["user"] },
  { name: "Dilan Rashid", email: "dilan.rashid@example.com", roles: ["user"] },
  { name: "Huda Faris", email: "huda.faris@example.com", roles: ["user"] },
];

export type OwnerSeed = { name: string; email: string; password: string };

/**
 * Creates the Owner admin and the demo accounts, or puts them back to their seed state.
 * Safe to run twice; the nightly demo reset reuses it.
 */
export async function seedAccounts(owner: OwnerSeed) {
  // Keyed by isOwner, so changing OWNER_EMAIL moves the one Owner admin instead of adding one.
  await User.updateOne(
    { isOwner: true },
    {
      $set: {
        name: owner.name,
        email: owner.email,
        emailVerified: true,
        passwordHash: await hashPassword(owner.password),
        roles: ["user", "superadmin"],
        blocked: false,
        isSeed: true,
        isOwner: true,
      },
      $unset: { blockReason: 1 },
    },
    { upsert: true },
  );
  await seedDemoAccounts();
}

/** The demo accounts alone, back to their seed state; the nightly reset leaves the Owner as is. */
export async function seedDemoAccounts() {
  for (const account of DEMO) {
    await User.updateOne(
      { email: account.email },
      {
        $set: { ...account, emailVerified: true, locale: "en", blocked: false, isSeed: true },
        $unset: { blockReason: 1 },
      },
      { upsert: true },
    );
  }
}
