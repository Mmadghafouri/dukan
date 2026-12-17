# Store App

A multi-vendor marketplace (one catalog, many sellers, new and used offers), built as a portfolio project.

## Sources of truth

- PRD (Claude doc "Store App PRD"): https://claude.ai/artifact/Ls5mFV6bXA48aC7aSBnkWw — read the relevant section before a task. Owner rules and the Design log live there.
- Design canvas "Store App UI prototypes", page A only: https://claude.ai/artifact/2G78zH7LiDd3LfXzoK7jcb — desktop frames are 1440 px (1280 content), mobile frames 390 × 844. Each frame's script is the behavior spec: use it as reference, never copy its HTML.
- `tasks/prd.md` is a copy of the PRD (rev 171, exported 2026-12-17) for offline reading. If it and the live doc disagree, the live doc wins; re-export to refresh it.

## Layout

pnpm monorepo, two apps, no shared code:

- `apps/client` — Next.js storefront and panels. Read `apps/client/CLAUDE.md` before working there.
- `apps/server` — Express API. Read `apps/server/CLAUDE.md` before working there.

The client gets its API types from the server's OpenAPI spec, never by importing server code.

## Tasks

The build plan is in `tasks/`: one file per phase, each with one main task and small numbered subtasks (status, output, check). Read `tasks/README.md` for how to pick a subtask and the rules every subtask must pass.

### When a task ends

Every time a subtask or a group of subtasks is finished, check it, then report it. Never skip a step or report a check you did not run.

**1. Check**

1. Run, from the root, for each app touched: `lint`, `typecheck`, `build` and `test`; then `pnpm format:check` for the whole repo.
2. Run each subtask's own **Check** line exactly as written (for example, call the route on the running server, or open the page at its widths in English and Persian).
3. Check the rules in `tasks/README.md` that apply (tests for new routes, `.env.example`, design frames, no sideways scroll).
4. Read the diff once (`git diff`) for leftovers: debug code, unused files, secrets, changes outside the subtask.
5. Set each finished subtask's status to Done in its phase file. A subtask whose check fails stays In progress.

**2. Report** to the owner, in plain English, in this order:

- **Done:** each subtask by number, with one line on what it does now.
- **Checks:** each check run and its result, with numbers (for example "9 of 9 tests pass, 83% coverage").
- **Changed from the plan:** anything built differently from the subtask text, and why; the phase file is updated to match.
- **Not checked:** anything that could not be verified, and why.
- **Needs you:** accounts, keys or decisions the next subtask waits on.
- **Next:** the next subtask or group, and a question whether to commit.

## Commands (run from the root)

- `pnpm install` — install everything
- `pnpm dev` — run client and server together
- `pnpm lint`, `pnpm typecheck`, `pnpm build` — run in both apps
- `pnpm format` / `pnpm format:check` — Prettier for the whole repo

## Working rules

- Smallest change that fully does the task; no speculative abstractions.
- Look up current library APIs with Context7 before using them.
- Never commit secrets. Each app has a `.env.example`; the owner pastes real keys into `.env` themselves. When a task needs a new service, stop and say which account to create.
- One branch and pull request per group of 3 to 6 subtasks that ship together; commit or push only when asked.
- Domain terms are in `GLOSSARY.md`; decisions after the PRD review are in `tasks/implementation-plan.md`.
- Demo data stays consistent with the PRD: buyer Sara Karimi, her store Karimi Tech, seller TechHaus, order SA-10482 (3 packages, $1,096.99), wallet $498.50 before checkout and $248.50 after.
- Replies to the owner are in plain English.
