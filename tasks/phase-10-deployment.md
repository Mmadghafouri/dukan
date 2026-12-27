# Phase 10: Deployment

Status: Done

**Main task:** the site runs in production on two free Vercel projects, with every service on its free plan.

**Done when:** a visitor on the production URL can buy as a guest, sign in, pay by wallet and card, watch the packages move, become a seller, list an offer, and the Super-admin can approve it.

PRD: Deployment, Services and credentials.

---

### 10.1 Server · Vercel project

Status: Done (server https://dukan-server-pied.vercel.app, client https://dukan-navy.vercel.app)

- Changed: reuses the dev Atlas cluster and Blob store (production and dev share data); `apps/server/index.ts` is Vercel's entry, since Vercel would otherwise pick `src/app.ts`.
- Owner: create a Vercel project with root `apps/server`; add MongoDB Atlas and Vercel Blob from the Storage page.
- Output: the Express app runs as a Vercel function; production env values set (SMTP, Google, Telegram, Pusher, QStash, MockGateway (`MOCKGATEWAY_SLUG`, `MOCKGATEWAY_API_KEY`, set 25 Dec 2026), DeepL, client URL, secrets).
- Check: production `/api/health` shows `db: "up"`.

### 10.2 Server · Webhooks and callbacks

Status: Done

- Done: MockGateway webhook delivers (200 in its logs, 26 Dec); a card payment placed SA-10485; both QStash schedules created; wallet deposits on phone and desktop work, and SA-10495's package moved paid → checking → sending → delivered on its own, with its notices.

- Owner: point the MockGateway webhook (`/api/payments/webhook`, POST, no authentication, attached to the gateway) and the QStash callbacks at the production server URL. Stripe was replaced by MockGateway on 25 Dec 2026 (5.28), so there is no Stripe webhook or signing secret.
- Output: the QStash signing keys in the env values; the nightly demo reset (03:00 UTC) and the hourly earnings release scheduled with `pnpm --filter server jobs:schedule`, run with the production `QSTASH_TOKEN`, no `QSTASH_DEV`, and `SERVER_URL` set to the public server address (it refuses otherwise).
- Check: a test deposit and one auto-processing step work in production; both schedules show in the Upstash console.

### 10.3 Client · Vercel project

Status: Done

- Done: site loads and signs in; preview links on pull requests; both apps run in Frankfurt (`fra1`, `vercel.json` in each app), next to the Atlas cluster; wrong sign-ins from two networks counted under two different IPs in `RateHit`.

- Owner: create a second Vercel project with root `apps/client`.
- Output: env values for the server URL, Pusher key and cluster (no payment key: MockGateway needs none in the client); the `/api/*` rewrite to the production server; preview links commented on each pull request.
- Check: the production site loads and signs in with first-party cookies.
- Check: rate limits see each visitor's own IP through the rewrite. From two different networks (for example phone data and home Wi-Fi), make wrong sign-ins and read the `RateHit` ids in Atlas (`signin:ip:<ip>:...`): each network must show its own IP, not a shared Vercel one. If they share one, every visitor shares one sign-in limit; fix `trust proxy` in `apps/server/src/app.ts` before launch.

### 10.4 Owner · Sign-in providers

Status: Done

- Done: Google redirect URI set; Google sign-in works. Telegram sign-in, connect and disconnect work in production (27 Dec).
- Changed: Telegram uses the new Telegram Login (`oauth.telegram.org`, `telegram-login.js`), which confirms in the visitor's Telegram app; the server checks its signed `id_token` against Telegram's keys. Telegram only signs in to an account that connected it on the profile page; otherwise the sign-in page answers `telegram_not_linked`. BotFather → bot → Login Widget lists the production sign-in and profile pages (all four languages) as Redirect URIs and the site as a Trusted Origin, so Telegram works on the production site only, not on localhost or previews.

- Owner: add the production redirect URI in Google Cloud and run `/setdomain` for the Telegram bot. Set `NEXT_PUBLIC_TELEGRAM_BOT_ID` (the digits before the `:` in the bot token) on the client project and redeploy.
- Check: Google and Telegram sign-in work in production. This is the first live Telegram test (moved from 3.10 and 3.18): sign in, then connect and disconnect it on the profile page.

### 10.5 Server · Production data and emails

Status: Done

- Changed: no seed run needed, since production uses the already seeded dev database. Emails arrive from Gmail SMTP with SPF, DKIM and DMARC passing; Gmail may file the first ones as spam until marked "Not spam".

- Output: the demo seed run against production; one real email of each type sent.
- Check: the seeded accounts and catalog show in production; each email arrives.

### 10.6 Repo · Pull request template

Status: Done

- Done: `.github/pull_request_template.md` with the live links; GitHub lists it as the repository's pull request template (27 Dec), so a pull request opened on the website starts with it.

- Output: `.github/pull_request_template.md` with the production link.
- Check: a new pull request shows the template.

### 10.7 Owner · Walkthrough

Status: Done

- Done: buy as a guest, sign-in, card and wallet payment, packages moving, become a seller, list an offer and Super-admin approval, on desktop and a phone (27 Dec).
- Changed: after Atlas warned about its 500-connection limit (27 Dec), each server copy keeps at most 5 database connections and closes idle ones after a minute (`apps/server/src/lib/db.ts`).

- Output: the walkthrough from "Done when" above, done on desktop and a phone.
- Check: every step works; any problem becomes a new subtask.
