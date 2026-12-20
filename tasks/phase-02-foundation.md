# Phase 2: Foundation

Status: Done

**Main task:** both apps are ready to build features on: config, errors, database, tests, API types, design tokens, UI primitives, languages and CI.

**Done when:** `/dev/ui` shows every primitive in English and Persian, the server answers `/api/health` with the database connected, and CI is green on a pull request.

PRD: Architecture and repository, Design system, Languages and RTL, CI and quality.

---

### 2.1 Client · Scaffold

Status: Done

- Output: Next.js 16 app in `apps/client` with TypeScript, Tailwind CSS 4, ESLint, the `@/*` alias and a `typecheck` script.
- Check: `pnpm --filter client lint`, `typecheck` and `build` pass.

### 2.2 Server · Scaffold

Status: Done

- Output: Express 5 app in `apps/server` (TypeScript, ESM); `src/app.ts` builds the app, `src/index.ts` listens; `GET /api/health` returns `{ "ok": true }`; `.env.example`.
- Check: `pnpm --filter server lint`, `typecheck` and `build` pass; the health route answers.

### 2.3 Server · Read config from the environment

Status: Done

- Output: `src/lib/env.ts` parses `process.env` with zod (`PORT`, `NODE_ENV`) and exports a typed `env`; `index.ts` uses it.
- Check: starting with `PORT=abc` exits with a message naming `PORT`.

### 2.4 Server · One error shape and a 404

Status: Done

- Output: `src/middleware/errors.ts` answers every error as `{ error: { code, message, fields? } }` with the right status, and never sends a stack trace when `NODE_ENV=production`; unknown `/api/*` routes return 404 in the same shape.
- Check: `GET /api/nope` returns 404 with `code: "not_found"`.

### 2.5 Server · Request validation

Status: Done

- Output: `src/middleware/validate.ts`, a `validate({ body, query, params })` middleware using zod; bad input becomes a 400 with `fields` listing each problem.
- Check: a test route with a bad body returns 400 with field errors.

### 2.6 Server · Tests

Status: Done

- Output: Vitest and Supertest set up; a `test` script; coverage thresholds (90% for money, ledger, orders and jobs folders, 60% elsewhere); tests for health, 404 and validation.
- Check: `pnpm --filter server test` passes.

### 2.7 Server · Database connection

Status: Done

- Owner: create a free MongoDB Atlas cluster and put `MONGODB_URI` in `apps/server/.env`.
- Output: `src/lib/db.ts` connects with Mongoose at start-up; mongodb-memory-server set up for tests; `MONGODB_URI` in `env.ts` and `.env.example`; `/api/health` returns `{ ok: true, db: "up" }`.
- Check: health shows `db: "up"` against Atlas; tests use the in-memory database.

### 2.8 Server · OpenAPI spec

Status: Done

- Output: the spec is built from the route zod schemas and served at `GET /api/openapi.json`.
- Check: the spec describes `/api/health`; a test checks it parses as OpenAPI 3.

### 2.9 Client · Design tokens

Status: Done

- Output: every token from the PRD's Tokens table and "First tokens to create" list as CSS variables in `src/app/globals.css`, mapped in Tailwind's `@theme` (colors, status pill pairs, radius-sm/md/lg/xl/sheet, shadow-float, duration-fast/base/page, ease-out).
- Check: classes like `bg-brand`, `text-ink`, `rounded-sheet` work; no raw hex outside `globals.css`.

### 2.10 Client · Fonts

Status: Done

- Output: Plus Jakarta Sans (400 to 800) and Vazirmatn loaded with `next/font`, exposed as font tokens (`font-sans`, `font-fa`); prices use Tailwind's built-in `tabular-nums` class.
- Check: the page renders in Plus Jakarta Sans; no layout shift on load.

### 2.11 Client · shadcn base and Button

Status: Done

- Output: shadcn/ui set up into `src/ui/` (`components.json` and `cn` written by hand: `shadcn init` would replace the tokens in `globals.css`); Button in four styles (red, ink, soft grey, white with line), heights 44/46/48/52, press scale 0.97 with Motion, focus ring per the PRD; Motion's `MotionConfig` with reduced motion; a `/dev/ui` page showing the buttons.
- Check: `/dev/ui` buttons match the canvas UI kit frame.

### 2.12 Client · Fields

Status: Done

- Output: Input, Textarea, Label, a Field wrapper (keeps the hint out of the label's name), hint text, live character counter, red invalid state (`aria-invalid`), and the red problems box shown above a main action; added to `/dev/ui`.
- Check: matches the UI kit; fields are 46 px on desktop and 52 px on mobile.

### 2.13 Client · Selection controls

Status: Done

- Output: Checkbox, Radio, Switch (52 × 32), Select, segmented control, Tabs (red underline desktop, ink pill mobile), filter chip (ink when on, with count), stock stepper; added to `/dev/ui`.
- Check: matches the UI kit; each state animates per the PRD.
- Note: built on Base UI (the base of shadcn's current style). The switch follows the PRD's Components for code (52 × 32, ink when on); the desktop frames draw a smaller red one.

### 2.14 Client · Overlays

Status: Done

- Output: Dialog, bottom Sheet (28 px top radius, grab handle, follows the finger), Popover and dropdown menu; added to `/dev/ui`.
- Check: all stay inside the viewport at 320 px; open and close animate.
- Note: the sheet is Base UI's Drawer, which handles the drag and swipe-down to close.

### 2.15 Client · Feedback pieces

Status: Done

- Output: status pill (every status and colour from the Tokens table), badge, Toast (Sonner, restyled: four types, bottom centre, 4 s, errors stay), skeleton with 1.4 s shimmer, empty state, inline confirmation box; added to `/dev/ui`.
- Check: `/dev/ui` shows every primitive and status label and matches the UI kit frame.
- Note: show toasts with `notify.*` from `src/ui/toaster.tsx`, which keeps errors until dismissed. On phones toasts sit 98 px up, above the tab dock.

### 2.16 Client · Languages and right to left

Status: Done

- Output: next-intl with `en` (no prefix), `fa`, `ar`, `ckb`; choice kept in a cookie; `lang` and `dir` on `<html>`; Vazirmatn and native digits for the three RTL locales; messages in `src/i18n/messages/`; USD price, number and date formatting helpers.
- Check: `/dev/ui` is left to right in English; `/fa/dev/ui` is right to left with Persian digits.
- Note: routes live under `src/app/[locale]/`, with `src/proxy.ts` for the locale redirect and cookie. Dates use each locale's own calendar, so Persian shows the Solar Hijri date. Only the page chrome and the primitives' own words are translated on `/dev/ui`; its demo content stays English.

### 2.17 Client · Unit tests

Status: Done

- Output: Vitest and Testing Library set up; a `test` script; one test for the price formatter and one for Button.
- Check: `pnpm --filter client test` passes.
- Note: the `@/*` alias comes from Vite's own `resolve.tsconfigPaths`, so no extra plugin; client `@types/node` moved to 22 to match the engine.

### 2.18 Client · API types and data layer

Status: Done

- Output: a `gen:api` script that turns `/api/openapi.json` into `src/lib/api-types.ts`; a typed fetch client in `src/lib/api.ts`; TanStack Query provider; a `/api/*` rewrite in `next.config.ts` to the server URL from env.
- Check: the client calls `/api/health` through the rewrite and the result is typed.
- Note: `gen:api` reads the spec from the running server (`pnpm --filter server dev` first); the generated file is left out of Prettier. `API_URL` defaults to `http://localhost:4000`. The client uses relative URLs, so it works in the browser only until a server component needs data.

### 2.19 Client · No-sideways-scroll test

Status: Done

- Output: Playwright set up; a test that opens every route at 320, 375, 390, 768, 1024, 1280 and 1440 px in English and Persian and fails if `scrollWidth > innerWidth`.
- Check: passes locally on `/dev/ui`.
- Note: routes are read from `src/app/[locale]`, so new pages are checked without editing the test; pages with a `[dynamic]` segment are skipped until they need sample params. Run with `pnpm --filter client test:e2e`; locally it reuses a running `pnpm dev`.

### 2.20 Repo · CI

Status: Done

- Output: `.github/workflows/ci.yml` running, for each app, typecheck, Prettier check and tests (plus the Playwright check for the client) on pull requests and pushes to `main`, with the pnpm cache; lint-staged pre-commit hook running ESLint and Prettier.
- Owner: turn on branch protection for `main` (required checks, review, no direct pushes).
- Check: CI is green on the pull request.
- Note: the format check runs Prettier on each app's folder; root files are formatted by the pre-commit hook. ESLint is in the hook, not CI (PRD, CI and quality). CI is green on `main`. `main` is protected since 20 Dec 2026, for admins too: changes need a pull request and all seven checks. No approval is required, because GitHub does not let a sole owner approve their own pull request.
