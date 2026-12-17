# Client (Next.js)

The storefront, checkout, and the user, seller and admin panels. Read the root `CLAUDE.md` first.

## Stack

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, shadcn/ui (restyled to the design), TanStack Query, react-hook-form + zod, nuqs (filter and sort state in the URL), next-intl, Pusher JS, Leaflet, Motion for React.

## Folders (`src/`)

- `app/` routes and layouts only
- `views/` page-level screens composed from widgets
- `widgets/` large sections: header, product rail, filters panel
- `modules/` feature logic per domain: API hooks, schemas, state
- `components/` reusable composed components: product card, price
- `ui/` restyled shadcn primitives
- `lib/` API client, query client, utils, Pusher
- `i18n/` next-intl config and messages (en, fa, ar, ckb)

Create a folder when the first file needs it.

## Design rules (from the PRD's owner rules)

- Light mode only. Fonts: Plus Jakarta Sans; Vazirmatn for right-to-left until the Yekan Bakh files arrive.
- Colours, radii and type come from the design tokens (CSS variables + Tailwind theme); no raw hex in components.
- Right to left for fa, ar and ckb: logical properties only (`ms-`, `pe-`, `start`, `end`); directional icons mirror.
- No page ever scrolls sideways at 320 to 1440 px, in English or Persian. Swipe rails are fine.
- Icons are drawn SVG icons; never type ★ ✓ → × as icons.
- Every product picture sits on the page grey `#F6F7F9`.
- Tables keep the main table style (grey header row, white rows, thin dividers). Amber is only for the waiting status labels (Checking, Pending, Paused, In progress, Return requested); never cream fills on tables, boxes or row tints.
- Mobile: no borders on cards, buttons, search or dock; nested radius = outer radius minus padding; a classy native-app feel.
- Buttons side by side or stacked are the same height and even width.
- No grid/list toggle, no Follow button or cover banner on the storefront, no store link field, no View cart button on mobile, no Demo guide page, no payment bank-check screen.
- Mobile checkout keeps the 4 steps (Cart, Address, Review, Payment).
- Columns and side-by-side boxes end at about the same height.
- Every change animates smoothly (numbers, lists, likes, page moves) — see the PRD's Motion section.

## Commands (from `apps/client`, or `pnpm --filter client <script>` from the root)

- `pnpm dev` — http://localhost:3000
- `pnpm lint`, `pnpm typecheck`, `pnpm build`
- `pnpm test` — Vitest unit tests (`src/**/*.test.ts(x)`)
- `pnpm test:e2e` — Playwright no-sideways-scroll check (`e2e/`); reuses a running `pnpm dev`
- `pnpm gen:api` — regenerate `src/lib/api-types.ts` from the running server's OpenAPI spec

## Tasks

In the root `tasks/` folder. See the root `CLAUDE.md` for how tasks work.
