# Phase 3: Accounts

Status: In progress

**Main task:** people can create an account and sign in four ways (password, email code, Google, Telegram), stay signed in safely, and manage their profile, all inside the shared header, footer and mobile dock.

**Done when:** a visitor signs up, verifies their email, signs out, signs in with a code, resets their password and edits their profile, on desktop and mobile, in English and Persian.

PRD: Roles and permissions, Authentication. Frames: A v2 · Sign in, M-SignIn, M-Forgot, A v2 · Profile and security, M-Profile, M-Account, Home header and footer, E-Code, E-Reset.

---

### 3.1 Server · User model

Status: Done

- Output: `modules/users/user.model.ts` with name, email, emailVerified, passwordHash, roles (user, seller, superadmin), locale, avatarUrl, blocked and blockReason, linked Google and Telegram ids, isSeed, isOwner and lastActiveAt. Email is optional (Telegram-only accounts have none); one account can hold all three roles.
- Check: tests for unique email, default role `user` and an account without email.

### 3.2 Server · Sessions and cookies

Status: Done

- Output: `modules/auth/session.model.ts` (hashed refresh token, family, device, last used); helpers that set a 15-minute access cookie and a rotating 30-day refresh cookie (httpOnly, Secure, SameSite=Lax); reusing an old refresh token revokes its whole family.
- Check: tests for rotation and for family revocation on reuse.

### 3.3 Server · Auth and role guards

Status: Done

- Output: `middleware/auth.ts` with `requireAuth` (also updates `lastActiveAt` at most once an hour) and `requireRole(role)`; `GET /api/auth/me`.
- Check: `/api/auth/me` is 401 without cookies and returns the user with them.

### 3.4 Server · Sign up, sign in, sign out, refresh

Status: Done

- Output: `POST /api/auth/signup` (name, email, password of 8 or more and not on a common-passwords list), `/signin`, `/signout`, `/refresh`.
- Check: tests for each, including a weak password and a wrong password.

### 3.5 Server · Rate limits

Status: Done

- Output: `middleware/rate-limit.ts` limiting sign-in, code sending and password reset per IP and per email.
- Check: a test hits the limit and gets 429 in the error shape.
- Built: counters live in MongoDB (not memory) so every Vercel instance shares them; 429s carry `Retry-After`.

### 3.6 Server · Email sending

Status: Done

- Owner: turn on 2-step verification on the Gmail account and create an app password; put `SMTP_USER` and `SMTP_APP_PASSWORD` in `.env`.
- Output: `lib/mailer.ts` (Nodemailer, Gmail SMTP); verification code (E-Code) and password reset (E-Reset) emails in all four languages, matching the email frames.
- Check: a real code email arrives in English and in Persian.
- Built: without SMTP keys, dev prints emails to the console; production refuses to start without them. Templates are in `modules/auth/code-email.ts`; code sign-in uses an E-Code variant headed "Your sign-in code".
- Checked 24 Dec 2026: real emails sent through Gmail (port 587) arrived in English and Persian; the owner confirmed them.

### 3.7 Server · Email codes

Status: Done

- Output: a 6-digit code model (expires in 10 minutes, 5 attempts, a new one after 60 s); `POST /api/auth/email/verify` and code sign-in (`/code/send`, `/code/verify`).
- Check: tests for expiry, attempt limit and resend wait.
- Built: also `POST /api/auth/email/send` (signed in) to send the verification code; signup does not send one by itself.
- Changed 26 Dec 2026 (owner's call): code sign-in was taken off the site. `/code/send`, `/code/verify` and the "Your sign-in code" email are removed; the expiry, attempt and resend tests now run on the password reset code.

### 3.8 Server · Forgot password

Status: Done

- Output: `POST /api/auth/password/forgot` sends a code; `/password/reset` sets the new password and signs out every other session.
- Check: a test shows old sessions stop working after a reset.
- Built: a reset also ends live 15-minute access tokens (`sessionsRevokedAt` on the user), then signs this device in.

### 3.9 Server · Google sign-in

Status: Done

- Owner: create a Google Cloud OAuth client with the localhost redirect URI; put `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `.env`.
- Output: server-side authorization code flow at `/api/auth/google` and its callback.
- Check: signing in with a real Google account creates or finds the user.
- Built: no Google library: the ID token comes straight from Google's token endpoint over HTTPS, so its claims are checked (issuer, audience, expiry) without a signature check, as Google's docs allow. A state cookie stops login CSRF. Success redirects to `/`; problems go to `/signin?error=` (`google_off`, `google_cancelled`, `google_failed`, `email_taken`, `blocked`). An existing account with the same email gets Google linked when its email is confirmed (3.11). New env `APP_URL` (the client's address, default `http://localhost:3000`).

### 3.10 Server · Telegram sign-in

Status: Done

- Owner: create a bot with BotFather; put `TELEGRAM_BOT_TOKEN` and `TELEGRAM_BOT_USERNAME` in `.env`.
- Output: `POST /api/auth/telegram` that checks the Login Widget hash with the bot token.
- Check: a test rejects a forged hash; a real Telegram sign-in is checked in production (10.4).
- Built: no library; the hash check follows Telegram's docs, keeps fields it doesn't know (Telegram signs them too) and refuses data over a day old. A new Telegram user gets an account with no email. The tests pass; the live sign-in moved to 10.4. `TELEGRAM_BOT_USERNAME` is only used by the client's widget (3.18).

### 3.11 Server · Account linking

Status: Done

- Output: accounts with the same verified email are linked; link and unlink Google and Telegram, refusing to remove the last sign-in method.
- Check: tests for linking and for the last-method refusal.
- Built: Google sign-in links to an account with the same email only when that account confirmed it, so nobody can claim an email first and wait for its owner; otherwise `email_taken`. Link Google with `GET /api/auth/google?link=1` (back to `/account/profile?linked=google`), Telegram with `POST /api/me/telegram`; unlink with `DELETE /api/me/google|telegram`. An email counts as a sign-in method (emailed codes), so unlinking is refused only when no email and no other provider remain. `GET /api/me` shows `google` and `telegram`. Two existing accounts are not merged: a provider already on another account is refused (`google_in_use`, `telegram_in_use`).

### 3.12 Server · Profile and sessions

Status: Done

- Output: `GET` and `PATCH /api/me` (name, email with re-verification, adding an email to an account without one, locale, password change; an email used by another account is refused); `GET /api/me/sessions` and revoke one.
- Check: tests for each.
- Built: changing the email or password needs the current password when the account has one; a new email is emailed a code and stays unconfirmed until it is entered; a new password signs out every other device. `GET /api/me` also returns `hasPassword`. Access tokens now carry their session id so the list can mark this device; an ended device keeps its access token for up to 15 minutes.

### 3.13 Server · Image uploads

Status: Done

- Owner: create a Vercel Blob store and put `BLOB_READ_WRITE_TOKEN` in `.env`.
- Output: `lib/blob.ts` and `POST /api/uploads` for images (type and size checked); avatar upload on the profile.
- Check: an avatar uploads and its URL is saved on the user.
- Built: the client sends the file itself as the body (`Content-Type: image/*`), so no multipart library is needed. JPEG, PNG and WebP up to 5 MB, judged by the file's first bytes rather than its declared type. Avatars go through `POST /api/me/avatar`, which uploads and saves the URL; `POST /api/uploads` returns a URL for later uses (product photos). Without `BLOB_READ_WRITE_TOKEN` both answer 503. Tests fake Vercel Blob; a real avatar upload to the owner's store was checked on 17 Dec.

### 3.14 Server · Seed accounts

Status: Done

- Output: `seed/` with a `seed` script (safe to run twice): the Owner admin from env values (`isOwner`; no other account can block, edit, demote or delete it or any seeded account), buyer Sara Karimi, and the owners of TechHaus, SecondLife and Mobile Hub; all marked `isSeed`.
- Check: running the seed twice leaves one copy of each account.
- Built: `pnpm --filter server seed` runs `seed/index.ts`, which calls `seedAccounts` in `seed/accounts.ts` (the nightly reset will reuse it). The Owner admin comes from `OWNER_EMAIL`, `OWNER_PASSWORD` and `OWNER_NAME`, is found by `isOwner` (so changing the email moves it instead of adding a second one), and gets its password reset to the env value on every run. Demo accounts use `example.com` emails and have no password; Sara Karimi and the three store owners (Omar Haddad, TechHaus; Lana Aziz, SecondLife; Karwan Ali, Mobile Hub) hold User and Seller. A rerun also unblocks and renames them back. The refusal of other admins' writes (403 `protected_account`) is built with the admin routes in 9.1.

### 3.15 Client · Desktop header and footer

Status: Done

- Output: `widgets/header` (demo bar, logo, language menu, Sign in or the account pill) and `widgets/footer`, per the PRD's header and footer rules; the language menu lists the four languages by their own names and keeps the choice.
- Check: matches the Home frame's header and footer at 1440 px, in English and Persian.
- Built: `widgets/header` (demo bar, logo, language menu, Sign in or the account pill) and `widgets/footer`, in the `[locale]` layout on every page. The logo is the design's black square with a white "d" and the wordmark "Dukan" in ink (owner, 17 Dec). The language menu and the footer select share `i18n/use-switch-locale.ts`: the choice is kept in the `NEXT_LOCALE` cookie and, when signed in, saved to the profile. `modules/auth/use-me.ts` started here as a plain query; 3.17 adds the `/refresh` retry. The pill links to `/account` and shows no wallet balance until wallets exist (phase 5); the account menu comes with the account pages. Search, bell, cart and the category row come in phases 4 to 6. The app-store badges are not links (there is no app), and help and legal links open About until those pages exist.

### 3.16 Client · Mobile chrome

Status: Done

- Output: the floating dock (Home, Categories, Cart, Account), the shared sticky header (Back, search pill, two icons) and tab roots with the logo.
- Check: matches the mobile frames at 390 px; the dock's active pill slides between tabs.
- Built: `widgets/dock` and `widgets/header/mobile-header.tsx`, in the `[locale]` layout under 768 px, where they replace the desktop header (the footer stays, with its columns stacked, and the page ends 98 px above the bottom so the dock never covers it). The ink pill slides with a Motion `layoutId`; a tab stays active on its inner pages, and pages that are not a tab show none. Home, Categories and Account show the logo tile (`Logo mark`, the "d" tile, not the canvas's old "S") in place of Back; Back goes home when there is no history. Search, bell and heart link to `/search`, `/notifications` and `/lists` (built in phases 4 to 7); the bell's dot and the cart count come with notifications and the cart. Home keeps this header until its own (logo, delivery address, bell, wide search) comes with Home in phase 4.

### 3.17 Client · Session handling

Status: Done

- Output: `modules/auth` with a `useMe` query, a single retry through `/refresh` on 401, and guards that send signed-out visitors from `/account`, `/seller` and `/admin` to Sign in.
- Check: a test for the retry; a signed-out visit to `/account` lands on Sign in.
- Built: the retry lives in the shared client (`lib/api.ts`, a custom `fetch` for openapi-fetch), so every call gets it, not only `useMe`. It refreshes only on a 401 with code `unauthorized` (a wrong password is also a 401 and must not refresh), and requests that fail together share one `/refresh` call, because the refresh token rotates and a second use would end the session family. `modules/auth/require-auth.tsx` is a client guard in the `account`, `seller` and `admin` layouts (the refresh cookie is scoped to `/api/auth`, so the proxy cannot see it); it sends visitors to `/signin?next=<page>` for 3.18 to use. `/account` has a placeholder page until 3.20.

### 3.18 Client · Sign in page

Status: Done

- Output: `/signin` with sign in, create account, email code, Google and Telegram, on desktop and mobile; problems shown in the red box above the button.
- Check: matches A v2 · Sign in and M-SignIn; every mode works against the server.
- Built: full screen, outside the store chrome: pages with the header, footer and dock moved into the `(store)` route group. Creating an account signs in at once and then asks for the emailed code ("Check your email"); the email is sent in the background because the server takes up to 20 s to send it. After any sign-in the page goes to `?next=` (only paths on this site) or Home; the Google callback still returns to Home. `?error=` from the Google callback shows in the red box. Forgot password links to `/forgot-password` for 3.19. Telegram keeps the designed button and opens the legacy widget's popup with `Telegram.Login.auth`, which needs the bot's numeric id (`NEXT_PUBLIC_TELEGRAM_BOT_ID`), not its username; Telegram's new OIDC library returns a signed JWT that the 3.10 hash check can't read. Mobile labels sit above the fields rather than inside them. The owner checked a live Google sign-in on 18 Dec. The live Telegram sign-in moved to 10.4 (owner, 18 Dec), when the site has a permanent public address; until `NEXT_PUBLIC_TELEGRAM_BOT_ID` is set, the button says Telegram is not available yet.

### 3.19 Client · Forgot password

Status: Done

- Output: the three steps (email, code, new password with strength bars) and a done screen, on desktop and mobile.
- Check: matches M-Forgot and the reset part of A v2 · Sign in.
- Built: `/forgot-password`, full screen like Sign in; the two share `widgets/auth-shell` and `modules/auth/use-auth-form`. Desktop has the same three steps as M-Forgot inside the Sign in card (the older desktop frame asks for the code and password together). The server checks the code only when the new password is saved, so a wrong or expired code goes back to the code step and keeps the typed passwords. The done screen leaves out "we emailed you a note about the change", because the server sends no such email.

### 3.20 Client · Account panel layout

Status: Done

- Output: `/account` layout with the three-card side menu (desktop) and the Account tab (mobile), linking only pages that exist so far.
- Check: matches the panel frames' side menu and M-Account.
- Built: `widgets/account-menu`, one component for both: beside every `/account` page on desktop, and the Account tab itself on mobile (inner pages hide it there). The identity card has the avatar, name, email and a Seller tag; "member since" waits for the API to send the join date. The menu has only Overview so far, so mobile has no menu card until Profile (3.21) joins; each later page adds its own row, and the Seller panel and Become an admin rows come with 8.x and phase 6. Sign out opens Home with a full page load, so nothing of the account stays in memory (the two frames disagree: Home on desktop, Sign in on mobile). The mobile language button opens a bottom sheet. The overview page shows only the greeting until 5.26.

### 3.21 Client · Profile and security page

Status: Done

- Output: `/account/profile` with name, avatar, email, password, linked Google and Telegram, active sessions with sign out, and language saved to the profile.
- Check: matches A v2 · Profile and security and M-Profile.
- Built: `views/profile`, one card per section. Changing the email asks for the current password, then shows the code boxes in the same card; an unconfirmed email can also be confirmed there at any time. `PATCH /api/me` gained `removeAvatar` for the frame's Remove button. An account without a password can set one, and the password card is hidden until there is an email. Sessions show the browser and system read from the user agent. Left out of the frames because the API has no such data: the phone field, each session's location, and the linked Google or Telegram name. Coming back from linking Google shows a toast. The Telegram popup code moved from Sign in to `modules/auth/telegram.tsx`. The menu now has a Profile row, so mobile's Account tab has its menu card, and the breadcrumb names the open page.
