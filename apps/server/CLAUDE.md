# Server (Express)

The API behind the client: catalog, offers, cart, checkout, orders, wallets, requests, reviews, questions and the admin tools. Read the root `CLAUDE.md` first.

## Stack

Express 5, TypeScript (ESM, NodeNext), Mongoose on MongoDB Atlas, zod validation, Nodemailer (Gmail SMTP), MockGateway (test payments, plain fetch), Pusher, Upstash QStash, a translation client, Vercel Blob for images.

## Folders (`src/`)

- `modules/` one folder per domain: routes, controller, service, model, schema, tests
- `jobs/` auto-processing handlers (QStash callbacks)
- `lib/` db, mailer, mockgateway, pusher, qstash, translate, blob
- `middleware/` auth, roles, rate limit, errors, i18n
- `seed/` demo data
- `app.ts` builds the Express app (tests import it); `index.ts` only starts listening

Create a folder when the first file needs it.

## Rules

- Every route lives under `/api` and validates its input with zod; the same schemas generate the OpenAPI spec the client uses.
- Money is stored in integer cents; money movements (wallet, refunds, payouts) run in a MongoDB transaction.
- Roles: User, Seller, Super-admin. Super-admin is the only admin role; admin requests follow auto-processing like seller requests; the Owner admin and seeded accounts are protected from other admins.
- Auth uses httpOnly cookies (15 min access token, rotating 30 day refresh token); the client reaches the API through its `/api/*` rewrite, so cookies stay first-party.
- Auto-processing advances waiting items through QStash delayed messages, with an idempotency key per item and target state.
- Config comes from environment variables; list every new one in `.env.example` without a real value.

## Commands (from `apps/server`, or `pnpm --filter server <script>` from the root)

- `pnpm dev` — http://localhost:4000, health check at `/api/health`
- `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm start`

## Tasks

In the root `tasks/` folder. See the root `CLAUDE.md` for how tasks work.
