# Open items (2026-12-25)

What is still open after the two QA passes and their fixes. No known bugs are open.

1. **Sign-in waits for an email.** A real sign-in takes about 5 s because the server sends the "new sign-in" email before it answers (`apps/server/src/modules/auth/auth.routes.ts`, the `notify(user._id, "new_sign_in", …)` calls in the password and Telegram sign-ins). Fix: send it in the background; update the notifications test that checks the notice right after sign-in.
2. **Signed-in pages are only lightly tested.** The checkout e2e test signs in and reaches checkout, but nobody has walked the account pages, the seller panel or the admin panel while signed in. Give the tester an email and password that can open all three, then run it on them.
3. **Run `build`.** Not run during this work, so the owner's dev server kept running. Stop `pnpm dev`, then run `pnpm build` from the root.
4. **Run the Sara checkout test** (`apps/client/e2e/sara-checkout.spec.ts`). It resets Sara's demo data (wallet $498.50, empty cart, next order SA-10482) and needs the Stripe test keys and `stripe listen` running.
5. **Decide how the branch ships.** `feat/9.20-9.25-admin-client` has 38 commits that are not on `main`: the admin pages plus the QA fixes. Push it as one pull request, or move the QA commits to their own branch off `main` first.

Reports: `tasks/test-report-2026-12-24.md` and `tasks/test-report-2026-12-24-pass2.md`.
