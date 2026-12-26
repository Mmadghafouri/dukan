# Phase 10: Deployment

Status: In progress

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

Status: In progress

- Done: MockGateway webhook delivers (200 in its logs, 26 Dec); a card payment placed SA-10485; both QStash schedules created. Left: a test deposit and one auto-processing step.

- Owner: point the MockGateway webhook (`/api/payments/webhook`, POST, no authentication, attached to the gateway) and the QStash callbacks at the production server URL. Stripe was replaced by MockGateway on 25 Dec 2026 (5.28), so there is no Stripe webhook or signing secret.
- Output: the QStash signing keys in the env values; the nightly demo reset (03:00 UTC) and the hourly earnings release scheduled with `pnpm --filter server jobs:schedule`, run with the production `QSTASH_TOKEN`, no `QSTASH_DEV`, and `SERVER_URL` set to the public server address (it refuses otherwise).
- Check: a test deposit and one auto-processing step work in production; both schedules show in the Upstash console.

### 10.3 Client · Vercel project

Status: Done

- Done: site loads and signs in; preview links on pull requests; both apps run in Frankfurt (`fra1`, `vercel.json` in each app), next to the Atlas cluster. Rate-limit check passed on 26 Dec: phone data and desktop showed two different IPs in `RateHit` (5 and 3 wrong sign-ins).

- Owner: create a second Vercel project with root `apps/client`.
- Output: env values for the server URL, Pusher key and cluster (no payment key: MockGateway needs none in the client); the `/api/*` rewrite to the production server; preview links commented on each pull request.
- Check: the production site loads and signs in with first-party cookies.
- Check: rate limits see each visitor's own IP through the rewrite. From two different networks (for example phone data and home Wi-Fi), make wrong sign-ins and read the `RateHit` ids in Atlas (`signin:ip:<ip>:...`): each network must show its own IP, not a shared Vercel one. If they share one, every visitor shares one sign-in limit; fix `trust proxy` in `apps/server/src/app.ts` before launch.

### 10.4 Owner · Sign-in providers

Status: In progress

- Done: Google redirect URI and Telegram `/setdomain` set; Google sign-in works. Left: the Telegram sign-in, connect and disconnect test.

- Owner: add the production redirect URI in Google Cloud and run `/setdomain` for the Telegram bot. Set `NEXT_PUBLIC_TELEGRAM_BOT_ID` (the digits before the `:` in the bot token) on the client project and redeploy.
- Check: Google and Telegram sign-in work in production. This is the first live Telegram test (moved from 3.10 and 3.18): sign in, then connect and disconnect it on the profile page.

### 10.5 Server · Production data and emails

Status: In progress

- Changed: no seed run needed, since production uses the already seeded dev database. Left: check each email type arrives.

- Output: the demo seed run against production; one real email of each type sent.
- Check: the seeded accounts and catalog show in production; each email arrives.

### 10.6 Repo · Pull request template

Status: In progress

- Done: `.github/pull_request_template.md` with the live links. Left: the check, on the first pull request opened after this merges.

- Output: `.github/pull_request_template.md` with the production link.
- Check: a new pull request shows the template.

### 10.7 Owner · Walkthrough

Status: Todo

- Output: the walkthrough from "Done when" above, done on desktop and a phone.
- Check: every step works; any problem becomes a new subtask.
