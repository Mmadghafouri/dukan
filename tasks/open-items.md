# Open items (2026-12-25)

What is still open after the two QA passes and their fixes. No known bugs are open.

1. ~~Sign-in waits for an email~~ **Done** (e32ccf1): the "New sign-in" notice is sent after the answer.
2. **Signed-in pages are only lightly tested.** A signed-in tester pass (Sara for the account and seller pages, the owner for admin) is running; its report goes to `tasks/test-report-2026-12-25-signed-in.md`.
3. ~~Run `build`~~ **Done**: built in a separate copy of the repo, beside the owner's dev server; both apps compile and all 288 pages generate, with no errors or warnings.
4. ~~Run the Sara checkout test~~ **Done**: it passes (order SA-10482, $250 from the wallet, $846.99 by test card; the webhook answered 200). Sara's demo data is now after-checkout: wallet $248.50.
5. **Decide how the branch ships.** `feat/9.20-9.25-admin-client` has 38 commits that are not on `main`: the admin pages plus the QA fixes. Push it as one pull request, or move the QA commits to their own branch off `main` first.

Reports: `tasks/test-report-2026-12-24.md` and `tasks/test-report-2026-12-24-pass2.md`.
