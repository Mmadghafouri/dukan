# Implementation plan: decisions of 17 Dec

The PRD review on 17 Dec settled 18 open points. This file says, for each area, what changes in scope, how it behaves, which edge cases it must handle, and what it adds to the data and the API. The phase files carry the matching subtasks; the PRD and `GLOSSARY.md` carry the same rules.

## 1. Accounts and roles

**Scope.** Any account can hold User, Seller and Super-admin at once. Become an admin requests are approved by auto-processing like seller requests. The seeded Super-admin is the Owner admin.

**Behavior**

- A Become an admin request (reason 20 to 300 characters) moves Pending → Approved after one X-second step while auto-processing is on, and waits for a Super-admin while it is off. Approval adds the Super-admin role.
- A Super-admin can send a Become a seller request and run a store.
- Any Super-admin can block, unblock, edit and demote other Super-admins and users, except the Owner admin and seeded accounts.
- One account owns at most one store; each store has exactly one owner.

**Edge cases**

- A second Become an admin request while one is open, or from someone who is already a Super-admin: refused with 409.
- A Super-admin demotes themselves: allowed, except the Owner admin, who cannot be demoted.
- A blocked Super-admin: every admin route answers 403; their sessions are revoked when they are blocked.
- A second Become a seller request from an account that owns a store: refused with 409.
- Any write by another account that targets the Owner admin or a seeded account (block, edit, demote, delete, password reset link): refused with 403 `protected_account`.

**Data and API**

- `User`: `roles: ("user" | "seller" | "superadmin")[]`, `isOwner: boolean` (true only for the seeded Super-admin), `isSeed: boolean`, `lastActiveAt: Date`.
- `Store.owner`: unique index, so one store per account.
- `AdminRequest` joins the job engine's auto-processable items (target states Approved).
- A middleware helper `assertNotProtected(target)` used by every admin user action.

Subtasks: 3.1, 3.14, 6.10, 9.1, 9.8, 9.9.

## 2. The shared demo and the nightly reset

**Scope.** New accounts start empty. A nightly job at 03:00 UTC resets the demo. Admin settings are not reset.

**Behavior**

- A new account has a $0 wallet, no orders and no store. Card fields (Payment step, wallet deposit) show the hint "Test card: 4242 4242 4242 4242, any future date, any CVC".
- The reset restores every seeded offer's stock and price, and the demo accounts to their seed state: Sara Karimi with $498.50 in her wallet, her 3-item cart and her Erbil address; the seeded stores' wallets; seed reviews and questions. Orders that seeded accounts placed during the day are deleted with their ledger entries.
- It deletes every visitor account (not seeded) with no activity for 7 days, with everything it owns: sessions, cart, addresses, lists, visits, notifications, reviews, questions, answers, votes, requests, its store, the store's offers and its wallets and ledger entries.
- Platform revenue is then rebuilt from the ledger entries that remain.

**Edge cases**

- A deleted visitor's store has packages in other people's orders: those packages stay, because each package keeps a snapshot of the store name and of each line's title, variant, condition and price from checkout. The store link on such a package is shown as plain text.
- A deleted visitor's offers in other carts and lists: removed from those carts and lists.
- A visitor who was active 6 days ago: kept. `lastActiveAt` updates on any signed-in request, at most once an hour.
- The reset fails half way: it runs one step per transaction and is safe to run again.
- Visitor Super-admins are deleted like any visitor once inactive for 7 days.

**Data and API**

- `Package`: `storeSnapshot { name, slug }`; `PackageLine`: `snapshot { title, variantLabel, condition, unitPriceCents }`.
- `jobs/demo-reset.ts` called by a QStash schedule (cron `0 3 * * *`) at `POST /internal/jobs/demo-reset`, signature checked.
- Seed data is the single source for the reset: the reset reuses the seed functions.

Subtasks: 3.1, 5.11, 6.16 (new).

## 3. Checkout and payment

**Scope.** No guest checkout. Four steps: Cart, Address, Review, Payment. Card payments and deposits use Stripe's Payment Element inside our pages.

**Behavior**

- A guest who presses Proceed to checkout goes to Sign in; after signing in, the guest cart merges into the account cart and the buyer lands on the Address step.
- A signed-in buyer with no verified email (for example Telegram only) sees an "Add your email" box on the Address step: enter an email, receive a 6-digit code, enter it, continue. Nothing else in checkout works until it is verified.
- Payment shows Stripe's Payment Element inline for card and wallet-plus-card. If a card needs 3D Secure, Stripe's own pop-up handles it; we build no screen for it. Then Pay goes straight to the result page.
- Wallet deposits use the same inline Payment Element ($5 to $10,000).

**Edge cases**

- The email being added already belongs to another account: refused with "This email is used by another account. Sign in with it to link your accounts."
- 3D Secure abandoned or failed: the result page shows Payment failed; the reservation is released; the wallet is not charged.
- Wallet plus card: the card is confirmed first; the wallet part is debited only in the same transaction that creates the order, so a failed card never touches the wallet.
- The Stripe webhook arrives twice: the order is created once (idempotency on the PaymentIntent id).

**Data and API**

- `POST /api/checkout/pay` returns a PaymentIntent client secret for card parts; the order is created by the `payment_intent.succeeded` webhook (or at once for wallet-only).
- `POST /api/wallet/deposits` returns a PaymentIntent client secret; credit on `payment_intent.succeeded`.
- `POST /api/me/email` (add or change email) + `POST /api/auth/email/verify` (existing).

Subtasks: 5.7, 5.11, 5.21, 5.22, 5.23.

**Changed 25 Dec 2026 (decided by the owner): MockGateway replaces Stripe.** Card payments and deposits go to MockGateway (mockgateway.com, test only, a gateway made from its Stripe template). Pay sends the buyer to MockGateway's page, where they choose the result; MockGateway sends them back to `/checkout/result` (or `/account/wallet`) with `?payment_intent=`, and `POST /api/payments/confirm` looks the payment up and places the order (or credits the deposit) once, or releases the hold if the card was declined or canceled. A buyer who pays but never comes back is caught by MockGateway's webhook (`POST /api/payments/webhook`), which looks the payment up the same way and trusts nothing in the body; it can't reach localhost, so in dev only the return confirms. The Stripe notes above are kept as history. Subtask: 5.28.

## 4. Money rules

**Scope.** Commission is taken from item prices only; shipping belongs to the seller; seller money waits for the return window; refunds pay back what the buyer paid.

**Behavior**

- Commission = commission rate × the package's item total (before discount, since the platform pays discounts). Shipping fee goes to the seller in full.
- Free shipping when the package's item total, before any discount, is $50 or more.
- Seller earning per package = item total − commission + shipping fee. It is pending from payment and becomes available when the 7-day return window closes (7 real days after delivery, also in demo mode). An hourly job moves due earnings from pending to available.
- Cancel or return refund = package item total + shipping − the package's share of the discount. The platform's discount cost for that share and the commission are reversed; the seller's pending earning is reversed.
- A return is only possible while the earning is still pending, so a seller's wallet never goes below zero.

**Edge cases**

- Discount split rounding: the shares are rounded to cents and the last eligible package takes the remainder, so the shares always add up to the discount.
- A return requested on day 7 and approved after the window closes: the earning stays pending while a return request is open, and moves only when the request is rejected or finished.
- Dukan (platform) packages: earning goes to platform revenue; commission is 100% by definition; same refund rules.
- The commission rate changes after checkout: packages use their snapshot.

**Data and API**

- `Package`: `itemsTotalCents`, `shippingCents`, `discountShareCents`, `commissionRate` (snapshot), `commissionCents`, `deliveredAt`, `earningAvailableAt` (deliveredAt + 7 days).
- Seller wallet shows each pending earning with its `earningAvailableAt` date ("available on 24 Dec").
- `jobs/release-earnings.ts` on a QStash hourly schedule at `POST /internal/jobs/release-earnings`.

Subtasks: 5.3, 5.6, 5.8, 5.11, 5.13, 6.6, 6.7, 6.17 (new), 8.9.

## 5. Catalog, search and content

**Scope.** Atlas Search powers search. The buy box picks the lowest price. Translated content's source language is the writer's panel language.

**Behavior**

- Search, suggestions and "Did you mean" use one Atlas Search index on products (titles and brand in all four languages, typo tolerance) plus one on stores, categories and brands.
- Buy box: among in-stock, not paused offers for the chosen variant and condition, the lowest price; ties go to the higher store rating, then the shorter handling time.
- When a seller or admin saves content, the language their panel is open in is the source; the other three are machine translated and marked "Translated". An edited translation is marked "Edited" and is not overwritten by later source changes until the editor chooses Re-translate.

**Edge cases**

- No offer in stock for the variant: the buy box shows Out of stock with the other variants that have stock.
- Atlas Search is not available in the in-memory test database: tests check the aggregation pipeline the code builds; one manual check runs against Atlas.
- A query in Persian digits ("۱۲"): normalised to Latin digits before searching.

**Data and API**

- Translated fields: `{ en, fa, ar, ckb, source: "en" | "fa" | "ar" | "ckb", edited: Locale[] }`.
- Search indexes are created by a script (`pnpm --filter server search:indexes`) so they live in the repo.
- `GET /api/search/suggest`, `GET /api/products?q=` and `GET /api/search/did-you-mean?q=`.

Subtasks: 4.5, 4.10, 4.11, 4.25, 8.2.

## 6. Become a seller identity documents

**Scope.** Same screens; documents are checked and never stored.

**Behavior**

- The Identity part keeps its fields (ID type, number, front and back photos). The server checks each photo is a JPEG or PNG under 5 MB and throws it away; it stores only `identityProvided: true` and the last 4 characters of the number.
- The form shows "Demo: documents are checked and not kept."

**Edge cases**

- A wrong file type or a file over 5 MB: the field shows the problem; nothing is uploaded to storage.

**Data and API**

- `POST /api/requests/seller` takes multipart form data; identity files are read in memory and discarded.

Subtasks: 6.9, 6.15.

## 7. Workflow

- One branch and one pull request per group of 3 to 6 subtasks that ship together; the group is named in the branch (`feat/2.4-2.6-server-errors-tests`).
- Ten phases: phase 1 is design (done), phases 2 to 10 are in `tasks/`.

## Not changed

Every other rule in the PRD stands as written.
