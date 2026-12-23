import { z } from "zod";
import { LOCALES, ROLES, type UserDoc } from "./user.model.js";

/** The user as the API sends it: never the password hash or admin-only fields. */
export const publicUser = z
  .object({
    id: z.string(),
    name: z.string(),
    email: z.string().nullable(),
    emailVerified: z.boolean(),
    roles: z.array(z.enum(ROLES)),
    locale: z.enum(LOCALES),
    avatarUrl: z.string().nullable(),
    createdAt: z.iso.datetime().meta({ description: "Member since" }),
  })
  .meta({ id: "User" });

export function toPublicUser(user: UserDoc): z.infer<typeof publicUser> {
  return {
    id: user.id,
    name: user.name,
    email: user.email ?? null,
    emailVerified: user.emailVerified,
    roles: user.roles as z.infer<typeof publicUser>["roles"],
    locale: user.locale,
    avatarUrl: user.avatarUrl ?? null,
    createdAt: user.createdAt.toISOString(),
  };
}
