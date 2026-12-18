import { describe, expect, it } from "vitest";
import { useTestDb } from "../../test/db.js";
import { User } from "./user.model.js";

useTestDb();

describe("User model", () => {
  it("gives a new account the user role only", async () => {
    const user = await User.create({ name: "Sara Karimi", email: "sara@example.com" });
    expect(user.roles).toEqual(["user"]);
    expect(user.emailVerified).toBe(false);
    expect(user.locale).toBe("en");
  });

  it("refuses a second account with the same email, in any case", async () => {
    await User.create({ name: "A", email: "same@example.com" });
    await expect(User.create({ name: "B", email: " SAME@example.com " })).rejects.toMatchObject({
      code: 11000,
    });
  });

  it("allows many accounts without an email", async () => {
    await User.create({ name: "Telegram one", telegramId: "111" });
    const second = await User.create({ name: "Telegram two", telegramId: "222" });
    expect(second.email).toBeUndefined();
  });

  it("lets one account hold all three roles", async () => {
    const user = await User.create({ name: "Admin", roles: ["user", "seller", "superadmin"] });
    expect(user.roles).toHaveLength(3);
  });

  it("never returns the password hash unless asked", async () => {
    await User.create({ name: "P", email: "p@example.com", passwordHash: "x:y" });
    expect((await User.findOne({ email: "p@example.com" }))?.passwordHash).toBeUndefined();
  });
});
