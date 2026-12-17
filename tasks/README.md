# Build plan

The whole build, from `prd.md`, split into phases. Decisions made after the PRD review are in [implementation-plan.md](implementation-plan.md); domain terms are in [GLOSSARY.md](../GLOSSARY.md). Each phase has one main task and a list of small, numbered subtasks, done in order.

| Phase | Main task                                              | File                                                             |
| ----- | ------------------------------------------------------ | ---------------------------------------------------------------- |
| 1     | Design (done 16 Dec, on the canvas)                    | —                                                                |
| 2     | Foundation: both apps ready to build features          | [phase-02-foundation.md](phase-02-foundation.md)                 |
| 3     | Accounts: sign up, sign in, sessions, profile          | [phase-03-accounts.md](phase-03-accounts.md)                     |
| 4     | Catalog and storefront: browse, search, product pages  | [phase-04-catalog-storefront.md](phase-04-catalog-storefront.md) |
| 5     | Cart, checkout and orders: buy with wallet and card    | [phase-05-checkout-orders.md](phase-05-checkout-orders.md)       |
| 6     | Live updates: notifications, auto-processing, requests | [phase-06-live-updates.md](phase-06-live-updates.md)             |
| 7     | Reviews, questions, lists and recent visits            | [phase-07-engagement.md](phase-07-engagement.md)                 |
| 8     | Seller panel                                           | [phase-08-seller-panel.md](phase-08-seller-panel.md)             |
| 9     | Admin panel                                            | [phase-09-admin-panel.md](phase-09-admin-panel.md)               |
| 10    | Deployment                                             | [phase-10-deployment.md](phase-10-deployment.md)                 |

## How to work

1. Pick the lowest-numbered subtask that is not Done, in the lowest unfinished phase.
2. Set its status to In progress. Read the PRD section and canvas frames it names.
3. Build exactly its **Output**, nothing more.
4. Set it to Done only when its **Check** and the rules below pass, then follow "When a task ends" in the root `CLAUDE.md` (check, then report).
5. A phase is Done when all its subtasks are Done and CI is green.

Status values: `Todo`, `In progress`, `Done`. One branch and pull request covers a group of 3 to 6 subtasks that ship together, named in the branch (for example `feat/2.4-2.6-server-errors-tests`).

Subtask labels: **Server** (`apps/server`), **Client** (`apps/client`), **Repo** (root files), **Owner** (something only the owner can do, such as creating an account or making a decision; the work waits for it).

## Rules every subtask must pass

- `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm format:check` and the tests pass.
- **Server:** every new route validates input with zod, appears in `/api/openapi.json` and has a Supertest test. Money is in integer cents. Money, ledger, orders and jobs code keeps 90% line coverage; the rest 60%.
- **Client:** every screen matches its desktop (1440) and mobile (390) frame, in English and Persian. No sideways scroll from 320 to 1440 px. Only design tokens, no raw hex. Motion follows the PRD's Motion in production section. Loading shows skeletons; empty lists show the empty state.
- Demo data matches the PRD: buyer Sara Karimi, her store Karimi Tech, seller TechHaus, order SA-10482 (3 packages, $1,096.99), wallet $498.50 before checkout and $248.50 after.
- New environment variables are listed in `.env.example` without real values.
