import { describe, expect, it } from "vitest";
import { verifyPassword } from "../modules/auth/password.js";
import { User } from "../modules/users/user.model.js";
import { useTestDb } from "../test/db.js";
import { seedAccounts } from "./accounts.js";

useTestDb();

const owner = { name: "Owner", email: "owner@example.com", password: "a-long-owner-pass" };

describe("seedAccounts", () => {
  it("leaves one copy of each account when run twice", async () => {
    await seedAccounts(owner);
    await seedAccounts(owner);

    const users = await User.find().select("+passwordHash");
    expect(users.map((u) => u.name).sort()).toEqual(
      [
        "Ali Hassan",
        "Daniel Petros",
        "Dilan Rashid",
        "Hassan Jaber",
        "Huda Faris",
        "Karzan Mahmoud",
        "Mustafa Adel",
        "Noor Saleh",
        "Rozhin Kareem",
        "Shilan Omer",
        "Yusuf Kamal",
        "Zahra Ahmed",
        "Karwan Ali",
        "Lana Aziz",
        "Lena Mansour",
        "Omar Haddad",
        "Omar Rahimi",
        "Owner",
        "Sara Karimi",
      ].sort(),
    );
    expect(users.every((u) => u.isSeed && u.emailVerified)).toBe(true);

    const admin = users.find((u) => u.isOwner)!;
    expect(users.filter((u) => u.isOwner)).toHaveLength(1);
    expect(admin.roles).toEqual(["user", "superadmin"]);
    expect(await verifyPassword(owner.password, admin.passwordHash!)).toBe(true);
  });

  it("puts a changed demo account back and moves the Owner admin to a new email", async () => {
    await User.updateOne(
      { email: "sara.karimi@example.com" },
      { name: "Changed", blocked: true, blockReason: "x" },
    );
    await seedAccounts({ ...owner, email: "new-owner@example.com" });

    const sara = await User.findOne({ email: "sara.karimi@example.com" });
    expect(sara).toMatchObject({ name: "Sara Karimi", blocked: false });
    expect(sara?.blockReason).toBeUndefined();
    expect(await User.countDocuments({ isOwner: true })).toBe(1);
    expect(await User.exists({ email: "new-owner@example.com", isOwner: true })).toBeTruthy();
    expect(await User.countDocuments()).toBe(19);
  });
});
