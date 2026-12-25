# Phase 5: Cart, checkout and orders

Status: Todo

**Main task:** a buyer fills a cart, checks out in four steps, pays by wallet, card or both, and sees the order split into one package per seller; wallets and the ledger record every cent.

**Done when:** Sara Karimi, with $498.50 in her wallet, buys the three cart items as order SA-10482 (3 packages, $1,096.99), paying $250 from the wallet and $846.99 by card, and has $248.50 left.

PRD: Marketplace money, Shopping flows (Cart, Checkout, Orders and packages, Cancel and return), Pages (User panel). Frames: A v2 · Cart, Address, Review, Payment, Result success and failed, Order detail, Orders, Wallet, Addresses, Invoice; mobile M-Cart to M-Result-Failed, M-Orders, M-Order, M-Wallet, M-Addresses, M-Invoice; E-Order.

---

### 5.1 Owner · Confirm the map provider

Status: Done

- Output: Leaflet with OpenStreetMap confirmed or replaced; the PRD open question is ticked.
- Check: the decision is written in the PRD.
- Decided 20 Dec 2026: Leaflet with OpenStreetMap; address search goes through the server, at most one request a second.

### 5.2 Server · Platform settings

Status: Done

- Output: `modules/settings` model seeded with commission 5%, shipping fee $4.99, free shipping from $50, auto-processing on, interval 10 s; `GET /api/settings/public`.
- Check: test returns the seeded values.
- Built: `modules/settings`: one settings document, created with its defaults the first time it is read (the seed reads it once) and never reset, so an admin's changes stay. The public route also gives the commission rate, for the seller pages; auto-processing stays private.

### 5.3 Server · Cart

Status: Done

- Output: cart model and `/api/cart` (add, change quantity capped by stock, remove, save for later), grouped by store with shipping per package (free when the package's item total before any discount is $50 or more) and flags for price or stock changes.
- Check: tests for the stock cap, free shipping at $50 (a discount never removes it) and the change flags.
- Built: `modules/cart`: routes `GET /api/cart`, `POST /api/cart/items`, `PATCH` and `DELETE /api/cart/items/:offerId`, all for signed-in buyers (a guest's cart stays in the browser). One line per offer, at most 50 lines. Each line keeps the price when it was last added or changed: `priceWasCents` shows while the price differs, `stockShort` while stock is below the quantity, and `available` is false when sold out, paused or hidden; changing the line accepts the new price. Lines that are not available count in the badge but not in the totals. The cart has no discount, so free shipping is judged on the item total alone; the checkout quote (5.9) must keep using the total before the discount.

### 5.4 Server · Guest cart merge

Status: Done

- Output: `POST /api/cart/merge` adds a guest cart's items into the account cart on sign-in.
- Check: tests for merging duplicates and the stock cap.
- Built: Merging adds each guest line like Add to cart does: quantities add up, capped by stock, and a saved line moves back into the cart. Offers sold out or gone since, and lines past the 50 limit, are skipped instead of failing the merge.

### 5.5 Server · Addresses

Status: Done

- Output: address model and `/api/addresses` (list, add, edit, delete, default); `GET /api/geocode` passes searches to Nominatim at most once a second, with a cache.
- Check: tests for each route and the rate limit.
- Built: `modules/addresses`, all for signed-in buyers. An address has the frame's fields: label (home, work, other), full name, phone, street, building (optional), city, country and the map pin (lat, lng); at most 20 a buyer. Every route answers the whole list, the default first. The first address becomes the default; deleting the default hands it to the newest other one. `GET /api/geocode?q=` (3 to 200 characters) answers repeats from a 30-day cache in MongoDB; a new search takes a one-second slot shared by every server instance, else answers 429 `busy` with Retry-After 1, so the client retries. Also 60 searches per IP per 15 minutes. Search only: no reverse lookup for a dragged pin (add it in 5.20 if the map picker needs it).

### 5.6 Server · Wallets and ledger

Status: Done

- Output: `modules/wallets` with user, seller (pending, each with its `earningAvailableAt` date, and available) and platform wallets, and an immutable ledger entry (wallet, type, amount, balance after, reference); one service posts entries and updates balances in a single MongoDB transaction.
- Check: tests that a wallet rebuilt from its ledger equals its balance; 90% coverage.
- Built: one `Wallet` model (kind user, seller or platform; owner is the User or the Store) with `availableCents` and `pendingCents`, and `LedgerEntry` (wallet, type, bucket available or pending, signed amount, balance after, ref to an order, package, request or Stripe payment). Entries refuse any update; deletes stay for the demo reset. `post()` in `ledger.ts` writes a batch in one transaction, or joins the caller's (5.11 creates the order in the same one); a wallet is created by its first money in; user and seller balances never go below zero (409 `insufficient_funds`, nothing written), the platform's may (discount costs). Releasing an earning is two `seller_earning` entries, pending out and available in. `rebuild()` works balances out from the ledger. Tests run on a one-node replica set (`useTestDb({ replSet: true })`). Changed: `earningAvailableAt` is not on the wallet or the ledger, since entries never change and the date is only known at delivery; it goes on the package (5.11, set at delivery in phase 6), and the seller wallet page lists pending packages with it.

### 5.7 Server · Wallet deposits

Status: Done

- Owner: create a Stripe account in test mode; put `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY` and `STRIPE_WEBHOOK_SECRET` in `.env`; install the Stripe CLI.
- Output: `POST /api/wallet/deposits` ($5 to $10,000) returns a PaymentIntent client secret for Stripe's inline Payment Element (no redirect); the `payment_intent.succeeded` webhook credits the wallet once.
- Check: a test card deposit shows in the balance; a repeated webhook does not credit twice.
- Built: `lib/stripe.ts` (503 `payments_off` without `STRIPE_SECRET_KEY`), `POST /api/wallet/deposits` (`amountCents` 500 to 1,000,000) creating a PaymentIntent with `automatic_payment_methods.allow_redirects: "never"` and `metadata { purpose: "deposit", userId }`, and `POST /api/stripe/webhook`, mounted before `express.json()` because the signature is over the raw body. `payment_intent.succeeded` for a deposit posts one `deposit` entry keyed on the PaymentIntent id; a unique ledger index on deposits makes a repeat (also at the same moment) change nothing. Added `GET /api/wallet` (balance and the latest 50 entries), which the check and 5.23 need and no subtask listed. Tests fake Stripe: the PaymentIntent call is mocked, webhooks are signed locally with the test secret. The publishable key goes in the client's `.env` (`NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`).

- Checked live on 22 Dec 2026 (Stripe sandbox): a $5 deposit paid with the test Visa showed in `GET /api/wallet` as one $5 deposit; `stripe events resend` delivered the same event again (answered 200) and the balance stayed $5.
- Dev setup: run `stripe listen --events payment_intent.succeeded,payment_intent.payment_failed --forward-to localhost:4000/api/stripe/webhook` beside `pnpm dev`; the webhook secret it uses is in `apps/server/.env`.
- Open decision (owner): seed USED20 ("Used items") as on the admin frame? It needs a fifth discount scope, by condition (new or used).

### 5.8 Server · Discount codes

Status: Done

- Output: discount code model (percent with optional cap, or fixed; scope cart, category, product or store; minimum total, dates, total uses, uses per user, first order only); a check-and-apply service that splits the discount across packages by their totals; seeded demo codes.
- Check: tests for every limit and the split.
- Built: `modules/discounts`. `Discount` (code of 4 to 16 letters or digits, kept upper case; percent with optional `maxCents`, or fixed `amountCents`; scope cart, category (with its subcategories), product or store; `minTotalCents` on the order's item total before the discount; `startsAt`, `endsAt` as the first moment it stops; `maxUses`, `maxUsesPerUser`, `firstOrderOnly`; `active` is the admin's Paused switch; `usedCount`) and `Redemption` (code, user, order). `checkDiscount()` refuses with 422 `invalid_code` and a message for the buyer, works the discount out on the eligible lines only (never more than them) and splits it with `splitDiscount()`: rounded shares, the last eligible package takes the remainder. `redeem()` counts a use inside the order's transaction (5.11) and refuses if the code was used up meanwhile. Seed: SAVE10, WELCOME5, AUDIO15, TECHHAUS10 (paused) and AUTUMN25 (used up) as on the admin frame, put back to that state on every seed. Changed: USED20 ("Used items") is not seeded, since its scope is a condition, not one of the four in the PRD.

### 5.9 Server · Checkout quote

Status: Done

- Output: `POST /api/checkout/quote` returns packages, shipping per package, discount, wallet use and the card amount.
- Check: Sara's cart quotes $1,096.99.
- Built: `POST /api/checkout/quote` with `{ code?, walletCents? }`. It takes the cart's available lines by package (409 `cart_empty` if none), the code's discount and each package's `discountShareCents` (free shipping still judged before the discount), the total, the wallet use (`walletCents`, by default the whole balance, never more than the balance or the total) and `cardCents`. Tested: Sara's cart is $1,096.99, $250 from the wallet and $846.99 by card; with SAVE10 it is $1,046.99. Until 5.11 adds orders, every buyer counts as on a first order (marked `shortcut:` in the code).

### 5.10 Server · Stock reservation

Status: Done

- Output: stock is held for 15 minutes when payment starts and released when payment fails or the time runs out.
- Check: tests for release on failure and on expiry.
- Built: `modules/checkout/reservation.ts`. `reserve(user, ref, items)` takes the stock off the offers for 15 minutes, all or none (409 `out_of_stock`); `ref` is the PaymentIntent id. `release(ref)` puts it back once; Stripe's `payment_intent.payment_failed` webhook calls it. `claimHold(ref)` (renamed in 5.11, was `confirmHold`) marks the hold used by its order; a hold that ran out or was released takes its stock again, or refuses with 409 `out_of_stock` if it is gone. `releaseExpired()` runs before every new hold and every minute from `index.ts` (marked `shortcut:`, moves to a QStash schedule in phase 6).

### 5.11 Server · Place an order

Status: Done

- Output: `POST /api/checkout/pay` by wallet, card or wallet plus card. Card parts return a PaymentIntent client secret; 3D Secure, if a card asks, is Stripe's own pop-up. The order is created once (keyed on the PaymentIntent id) by the webhook, or at once for wallet-only; the wallet part is debited in the same transaction. Creates the order (number `SA-…`) and one package per store with the commission rate snapshot, `itemsTotalCents`, `shippingCents`, `discountShareCents`, `commissionCents` (rate × item total only), a store snapshot and line snapshots (title, variant, condition, price); writes the ledger entries (payment, seller pending earning = items − commission + full shipping, commission, discount cost).
- Check: tests for all three payment ways, a repeated webhook, a failed card leaving the wallet unchanged, and the discount shares adding up to the discount.
- Built: `modules/orders` with `Order` (number `SA-10001` up from a counter, buyer, an address copy, discount, totals, wallet and card parts, `paymentIntentId` unique) and `Package` (store and its snapshot, line copies, totals, `discountShareCents`, `commissionPercent` and `commissionCents`, status Paid with its history, `deliveredAt` and `earningAvailableAt` for phase 6). `POST /api/checkout/pay` takes the quote's `{ code?, walletCents? }` plus `addressId`. Wallet alone: holds the stock and places the order at once (201 `orderNumber`); anything failing puts the stock back and writes nothing. With a card part: a PaymentIntent for the card amount, the stock held with the order draft, and the `payment_intent.succeeded` webhook places it once. One transaction writes the order, packages, the code's use and the ledger: the wallet debit, each seller's pending earning, the commission and the platform's discount cost. Dukan's own packages take 100% commission and their shipping goes to the platform at once. The quote now checks real orders for first-order codes. Changed: the body needs `addressId` (the order keeps a copy of the address, for the invoice); a card part under $0.50 is refused (422 `card_minimum`, Stripe's minimum); a card that succeeds after its 15-minute hold still places the order if the stock is still there; if the order can't be placed (stock gone, wallet or code used meanwhile), the stock goes back and the card's money is credited to the wallet as a deposit. Line titles are copied in the buyer's language only (marked `shortcut:`).
- Left for 5.22: the client learns the card order's number after the webhook; 5.12's orders list (or a lookup by PaymentIntent id) gives it.

### 5.12 Server · Orders API

Status: Done

- Output: `GET /api/orders` (status filter) and `GET /api/orders/:number` with packages, each package's history and the order status worked out from its packages (for example "Partly delivered"); invoice data.
- Check: tests for the worked-out status.
- Built: `modules/orders/orders.routes.ts`. `GET /api/orders` (newest first, `?status=`) and `GET /api/orders/:number` (404 if not the buyer's) answer the same `Order` shape: address copy, discount, totals, wallet and card parts, `paymentIntentId` (so the client finds the order a card placed, for 5.22), `invoiceNumber` (`INV-` + the order's digits), and each package with its id, store, status, history, items and total. Commission is not shown to the buyer. `orderStatus()`: cancelled packages are left out (all cancelled is Cancelled, all returned is Returned); any delivered or returned makes it Partly delivered, all of them Delivered; before that the slowest package's stage (confirmed by the owner, 22 Dec 2026). Changed: the status filter works on the worked-out status, so the list loads all the buyer's orders (marked `shortcut:`); Return requested joins in 5.14.

### 5.13 Server · Cancel a package

Status: Done

- Output: `POST /api/packages/:id/cancel` while Paid or Checking: refund what was paid for the package (items + shipping − its discount share) to the wallet at once, reverse the seller's pending earning, the commission and the platform's discount cost share, restore stock.
- Check: tests for each allowed and refused state; ledger balances stay correct.
- Built: `modules/orders/cancel.ts` and `packages.routes.ts`. `POST /api/packages/:id/cancel` (the buyer's own package, else 404) answers `{ refundCents }`. One transaction marks the package Cancelled with its history, writes the reverse of each package entry from 5.11 (refund to the buyer's wallet, seller pending earning out, commission out, the platform's discount cost back; for Dukan's own package the shipping comes off the platform wallet) and puts the stock back. Sending, Delivered, Returned or already Cancelled: 409 `not_cancellable`, nothing written. Two cancels at once refund once. Tested: every wallet still matches its ledger and no money appears or vanishes. Not changed by a cancel: the discount code's use stays counted, even if every package is cancelled (decided by the owner, 22 Dec 2026).

### 5.14 Server · Ask for a return

Status: Done

- Output: `POST /api/packages/:id/return` within 7 real days of delivery (also in demo mode), with a reason and optional photos; the package shows Return requested and its seller earning stays pending while the request is open (processing comes in phase 6).
- Check: tests for the 7-day limit.
- Built: `modules/orders/return.ts` and `packages.routes.ts`. `POST /api/packages/:id/return` (the buyer's own package, else 404) takes a reason (`changed_mind`, `damaged`, `not_as_described`, `wrong_item`, as on the order frame), optional details (up to 500 characters) and up to 3 photos, each a URL from `POST /api/uploads` in the buyer's own folder. One conditional update moves a package delivered in the last 7 days to the new `return_requested` status, with its history and the request on the package (`returnRequest`, also shown in the order view). Not delivered, already asked or past 7 days: 409 `not_returnable`, nothing written. No money moves, so the seller's earning stays pending; phase 6.7 processes the request and 6.x skips packages in `return_requested` when releasing earnings. The order's worked-out status is Return requested while any package has an open request (decided by the owner, 22 Dec 2026).

### 5.15 Server · Order email

Status: Done

- Output: the order confirmation email (E-Order) in the buyer's language.
- Check: a real email for SA-10482 matches the frame.
- Built: `modules/orders/order-email.ts`. `orderEmail()` builds E-Order in the buyer's language (en, fa, ar, ckb; right to left with native digits, Persian dates in the Solar Hijri calendar): items with store and condition, items, shipping, discount, total, wallet and card parts, the address, Track your order (`/account/orders/:number`) and Choose which emails you get (`/account/notifications`). `sendOrderEmail()` sends it after a wallet-only order (`/api/checkout/pay`) and after the Stripe webhook places a card order; it never fails the order. Changed from the frame (decided by the owner, 22 Dec 2026): no arrival date (no delivery estimate exists yet; add it with the seller's ships-within in phase 8); the card line asks Stripe for the brand and last 4 digits and says "Paid by card" if Stripe can't answer; times are in UTC, like the website. Item pictures show only for https images, since email clients block the seeded drawings (data: SVG), so those show a grey tile. Sent while the buyer waits (marked `shortcut:`). Waiting on: a real send needs `SMTP_USER` and `SMTP_APP_PASSWORD` in `apps/server/.env`; the rendered SA-10482 HTML was compared with the frame in a browser instead.
- Checked 24 Dec 2026: real emails sent through Gmail (port 587) arrived in English and Persian; the owner confirmed them.

### 5.16 Server · Checkout demo seed

Status: Done

- Output: Sara's wallet $498.50 and cart of three items (Nova X12 Pro from TechHaus, used Aurel headphones from SecondLife, Lumo bulb from Mobile Hub, $1,092.00), her Erbil address, and the order counter set so her next order is SA-10482.
- Check: seed values match the Cart and Payment frames (balance $498.50, not $250).
- Built: `seed/checkout.ts`, run by `pnpm --filter server seed` after the discounts. The wallet is brought to $498.50 by one `adjustment` ledger entry for the difference (new ref kind `seed`), so the balance still equals its ledger. The cart is the Cart frame's: the three items at quantity 1, the bulb seen at $35 (now $39, so the cart flags the change) and Kite Buds 2 from Dukan saved for later. Two addresses from the Addresses frame: Home (60 Meter Street, Building 12, Floor 3, Erbil, the default) and Work (Empire Business Towers, Tower B, Floor 9). The counter only moves forward (`$max`), so a rerun after Sara has ordered never reuses a number; getting SA-10482 again needs her orders deleted, which is the nightly reset's job (6.16). Changed: two addresses instead of one, the saved item and the price flag, because the frames show them. Not done (owner, 22 Dec 2026): the Wallet frame's history; see 5.23. The address map points are estimates.

### 5.17 Client · Cart page

Status: Done

- Output: `/cart` grouped by seller with quantity, remove, save for later and change flags; guest cart in local storage merged on sign-in; cart count on the header and dock.
- Check: matches A v2 · Cart and M-Cart; the badge says 3.
- Built: `/cart` (`views/cart/cart-view.tsx`) with the checkout stepper (`widgets/checkout-steps`, current step only; done steps come with 5.21): a card per seller with package number and ships-within, the free-shipping pill (desktop) or progress bar (mobile), quantity capped by stock (mobile minus turns into remove at one), Save for later, Remove, the price-changed, low-stock and no-longer-available flags, the package figures, Saved for later with Move to cart, the order summary, and on mobile a total-and-Checkout bar above the dock. `modules/cart`: `useCart` and `useCartAction` (TanStack Query) serve both guests and accounts; a guest cart lives in local storage (`guest-cart.ts`, tested) and is merged once on the first account load after sign-in, then cleared. The header and dock show the count, which pops when it changes. Changed: a new public route `POST /api/cart/preview` shapes the guest's lines like the account cart without saving anything (the cart routes need sign-in, so a guest cart had no way to get names, prices or shipping); cart lines gain `storeName` (Saved for later shows the seller); the client API types are regenerated. A guest's Saved for later lines are not merged on sign-in (marked `shortcut:`). Cart changes run one at a time in order and show at once (`applyAction`, tested), so quick presses are never lost; Add to cart ignores a second press while the first is on its way. A failed load shows Your cart could not be loaded with Try again (cart page and mini-cart); browser-cart lines the server would refuse are skipped, so one bad line can't break a guest's cart. Checkout links go to `/checkout/address`, which 5.21 builds; guests go to Sign in first.

### 5.18 Client · Add to cart

Status: Done

- Output: Add to cart on the buy box and other sellers; on mobile it flies to the dock's Cart, pops the badge and opens the Added sheet; the buy bar then shows the stepper.
- Check: matches the product page frames and the mobile Added popup.
- Built: Add to cart in the desktop buy box (turns into a check for a second while the badge pops) and a small add button on each other seller's offer. On mobile a buy bar above the dock (`views/product/buy-bar.tsx`) shows the price, seller and ships-within with Add to cart; adding flies a copy of the product picture into the dock's Cart (skipped under reduced motion), the badge pops and the Added sheet opens (count, the line, cart total, Go to cart, Continue shopping); the bar then shows In your cart with the stepper. The bottom sheet gained optional `icon` and `description`. Changed: the bar shows ships-within instead of an arrival date, since no delivery estimate exists yet (same as the order email).

### 5.19 Client · Mini-cart

Status: Done

- Output: the header cart icon opens the mini-cart (items with remove, subtotal, Edit cart, Proceed to checkout, empty state).
- Check: matches the Product page mini-cart state.
- Built: `widgets/header/mini-cart.tsx`: the header's cart icon with its count opens a popover with each line (picture, title, condition, seller, quantity, price, remove), the subtotal, the at-checkout note, Edit cart and Proceed to checkout, or the empty state with Continue shopping.

### 5.20 Client · Addresses

Status: Done

- Output: the add-address modal with a Leaflet map picker (bottom sheet on mobile), shared by checkout and `/account/addresses`; the address chip in the header.
- Check: matches A v2 · Addresses, M-Addresses and M-Address-New.
- Built: `modules/addresses`: `useAddresses` and `useAddressAction` (every answer is the whole list, which replaces the cache), `MapPicker` (Leaflet with OpenStreetMap tiles, loaded in the browser only; the pin stays in the centre and the map moves under it; a search box over the map goes through `GET /api/geocode` and retries once on `busy`; Use my location) and `AddressForm` (a modal from 768 px, a bottom sheet below; Home / Work / Other, the fields, Make default; the same form edits). `/account/addresses` (`views/addresses`) with the frame's cards, Set as default, Edit and Delete; Wallet and Addresses rows in the account menu. The header's second row shows Deliver to (the default address's label), linking to the Addresses page (decided by the owner, 22 Dec 2026). Changed: moving the pin changes only the point; the fields fill in only from a search result (no reverse lookup, decided by the owner, 22 Dec 2026). The mobile sheet also has the Country field, which the server needs and M-Address-New leaves out. Fields use the house `Input` (label above) rather than the frame's label-inside boxes.

### 5.21 Client · Checkout, Address and Review

Status: Done

- Output: `/checkout` four-step stepper (Cart, Address, Review, Payment) with the Address and Review steps and the sticky total bar on mobile; a guest pressing Proceed to checkout goes to Sign in and comes back to Address with the merged cart; an account without a verified email (Telegram only) gets an "Add your email" box with a 6-digit code before it can continue.
- Check: matches A v2 · Address and Review, M-Address and M-Review; a Playwright test for the guest sign-in return and one for the email box.
- Built: `/checkout/address`, `/checkout/review` (behind sign-in; a guest goes to Sign in and comes back), `views/checkout` with shared parts (title and steps, summary, trust card, the mobile total bar above the dock) and `modules/checkout` (`useQuote`, which waits for the cart so a guest cart is merged before the first quote; the chosen address, kept for the tab). The steps widget now shows done steps as a red check that links back. Address: saved addresses as radio cards, Add a new address (Save and deliver here picks it), and the "Add your email" box (`AddEmail`: add an email, then the 6-digit code; Continue stays off until confirmed). Review: Deliver to with Change, a card per package (desktop) or one list (mobile), the summary. Playwright: `e2e/checkout.spec.ts` (guest sign-in return with the cart merged; the email box). Changed: no arrival dates, ships-within instead (no delivery estimate exists yet, as on the cart); the mobile steps keep the dock, like the cart page.

### 5.22 Client · Payment and result

Status: Done

- Output: Payment step (discount code, wallet, card with Stripe's inline Payment Element, or both; hint "Test card: 4242 4242 4242 4242, any future date, any CVC") and `/checkout/result` for success and failure; Pay goes straight to the result (no 3D Secure screen of our own).
- Check: matches A v2 · Payment, both Results, M-Payment, M-Result and M-Result-Failed.
- Built: `/checkout/payment` (`views/checkout/payment-step.tsx`): the discount code (checked with the quote route; the server's reason shows when refused), then Wallet and card, Stripe test card or Wallet only (offered only when the wallet covers the order). Wallet and card has an amount field filled with the whole balance, so Sara can take $250 (decided by the owner, 22 Dec 2026); `modules/checkout/split.ts` works out the split and refuses a card part under $0.50 (tested). `modules/payments/card-payment.tsx`: Stripe's Payment Element inside the page before the payment exists (deferred intent); Pay checks the card, calls `/api/checkout/pay`, then confirms with Stripe without leaving the page. Wallet only goes straight to `/checkout/result?order=`; a card goes to `?pi=`, where the page waits for the webhook's order (looked up by PaymentIntent id, up to 20 s); a declined card goes to `?failed=1` with Stripe's reason. Changed: both PaymentIntents (orders and deposits) now use `allowed_payment_method_types: ["card"]` instead of automatic methods, because Stripe refuses a cards-only Payment Element against an automatic intent (found on a live run). The desktop code box sits above the summary, as on A v2 · Payment.
- Checked live on 22 Dec 2026 with `stripe listen` running: Sara paid $250 from the wallet and $846.99 by the test card, the webhook placed SA-10482 (3 packages, $1,096.99) and her wallet showed $248.50; the result page matched A v2 · Result and M-Result. A $5 card top-up was credited the same way. The test order was then deleted (its packages and ledger entries too), the touched wallets rebuilt from their ledgers, stock put back and the counter set back to 481, so SA-10482 is free for 5.27 (decided by the owner). Fixed on that run: the result page refreshes the cart and wallet once the webhook's order shows up. Added after that run: `POST /api/checkout/release` (`{ paymentIntentId }`, the buyer's own hold, else 404). It cancels the PaymentIntent with Stripe so it can never succeed later, then puts the held stock back at once; if Stripe says the payment already went through it answers 409 `payment_done` and keeps the hold. The Payment step calls it whenever a card payment fails after it was created, because Stripe sends no `payment_failed` event when a card fails before it is charged, and the stock would otherwise stay held for 15 minutes. Tested, and checked live with no webhook listener: a declined card left nothing held and all 3 items buyable.

### 5.23 Client · Wallet page

Status: Done

- Output: `/account/wallet` with balance, deposit (inline Payment Element with the test-card hint) and history; the wallet balance in the account pill.
- Check: matches A v2 · Wallet and M-Wallet.
- Waiting on: the seed gives Sara one `adjustment` entry (+$498.50), not the frame's 8-entry history (deposits, payments for SA-10088 to SA-10277, refunds). Decided by the owner, 22 Dec 2026: seed that history later, together with Sara's past orders, so its order links work.
- Built: `/account/wallet` (`views/wallet`): the balance tile, Deposited, Spent from wallet and Refunds received, the history (table on desktop, list on mobile) with All, Deposits, Payments, Refunds, and Add money (quick amounts, an amount field that reads Persian and Arabic digits, $5 to $10,000, then the inline card form with the test-card hint; the balance updates once the webhook credits it). The wallet balance shows in the account pill and the account menu. Changed: `GET /api/wallet` now also answers each entry's `orderNumber` and `refundFor` (cancel or return) and the history `totals`, because the page needs them and the ledger keeps only ids; the totals' sub-lines say "2 deposits" and "1 refund" rather than the frame's "this year" and "1 return, 1 cancellation". The mobile top-up keeps the PRD's $10,000 limit (M-Wallet says $1,000).

### 5.24 Client · Orders and order detail

Status: Done

- Output: `/account/orders` with a status filter; order detail with each package's timeline, inline cancel confirmation and the return form.
- Check: matches A v2 · Orders, Order detail, M-Orders and M-Order.
- Built: `/account/orders` (`views/orders/orders-view.tsx`): the count, a search by order number or product (desktop), the chips All, On the way, Delivered, Returned, Cancelled with counts (an open return request counts as Returned, decided by the owner, 23 Dec 2026), a table on desktop and cards on mobile, and the empty and no-match states. `/account/orders/[number]` (`order-view.tsx`): a card per package with the seller, its items, the Paid, Checking, Sending, Delivered steps with their times, a red note once cancelled and a grey one while a return is open or done, Cancel package with the inline confirmation (Paid or Checking), and Return item with the return form (`return-form.tsx`: reason, details, and up to 3 photos uploaded through `POST /api/uploads`, decided by the owner, 23 Dec 2026); then Payment (items, shipping, discount, total, wallet, card, refunded to wallet) and Delivery address, and Invoice and Get help (to `/help`). `modules/orders/use-orders.ts` holds the queries, the cancel and return calls (which refresh the orders and the wallet) and the rules (tested). The account menu has an Orders row with "N on the way", and the crumbs show the order. Changed: the card shows as "Card", not "Visa •• 4242", since orders don't keep the card brand (decided by the owner, 23 Dec 2026). No Demo mode box (auto-processing is phase 6), no Write a review (phase 7), and no arrival dates (none exist yet): the footer of each package says what is happening instead. The account layout is wrapped in Suspense, because an order's page has a URL parameter. Checked live: cancelling a package put $154 back in Sara's wallet at once, and a return with a photo was saved.

### 5.25 Client · Invoice

Status: Done

- Output: the invoice page for an order with Print, Download PDF (the browser's print to PDF) and Share.
- Check: matches A v2 · Invoice and M-Invoice for INV-10482.
- Built: `/invoice/INV-…` (`views/invoice/invoice-view.tsx`), a page of its own outside the store's header, footer and dock, so printing shows only the invoice: the number, order, issue date and Paid; billed and shipped to (with the account's email); sold through Dukan with the sellers; the items with seller, condition, quantity and price; items, shipping, total, paid from wallet, paid by card and balance due. Print and Download PDF both open the browser's print dialog; on mobile, Share (the share sheet, or copies the link) and Download PDF sit in a bar at the bottom. Changed: amounts follow the site's format, so whole dollars show no cents ($899, not $899.00), and the card part reads "Paid by card".

### 5.26 Client · Account overview

Status: Done

- Output: `/account` overview with recent orders and wallet balance.
- Check: matches A v2 · Account overview for the parts built so far.
- Built: `/account` (`views/account/overview-view.tsx`) on desktop: Hi, the member-since month, Continue shopping, the Wallet balance and On the way tiles, and Recent orders (the last 3). On mobile the Account tab gained the black wallet card with Top up, the On the way tile, and the member-since line. `GET /api/me` now also returns `createdAt` ("Member since"). Not built yet: the Admin access tile and the requests card (phase 6 requests), notifications (phase 6), and the To review and Lists tiles (phase 7).

### 5.27 Client · Checkout end-to-end test

Status: Done

- Output: a Playwright test: a guest adds three items, signs in as Sara, pays $250 from the wallet and the rest by test card, and sees SA-10482.
- Check: the test passes and the wallet shows $248.50.
- Built: `e2e/sara-checkout.spec.ts`: a guest adds the Nova X12 Pro, the used Aurel headphones and the Lumo bulb from their pages, goes to checkout, signs in as Sara, keeps her Home address, takes $250 from the wallet and pays $846.99 with the test card in Stripe's form, sees SA-10482 on the result page and $248.50 on the Wallet page. Before it starts it runs `pnpm --filter server e2e:reset` (`seed/e2e-reset.ts`, tested): Sara's orders are undone (stock, every ledger entry they wrote in any wallet, code uses, open holds), the counter goes back so her next order is SA-10482, her cart is emptied (the guest's cart fills it) and she gets a password from `E2E_SARA_PASSWORD` (new, in `.env.example`), which the test makes up each run; the script refuses to run in production (decided by the owner, 23 Dec 2026). To run it: the API with its Stripe keys, `stripe listen --events payment_intent.succeeded,payment_intent.payment_failed --forward-to localhost:4000/api/stripe/webhook`, then `pnpm --filter client test:e2e`. `E2E_BASE_URL` points Playwright at another port. Checked on 23 Dec 2026: passed four runs in a row; afterwards Sara was reset and seeded again, so SA-10482 is free.

### 5.28 Server + Client · MockGateway instead of Stripe

Status: Done

- Owner: create a MockGateway account and a gateway from the Stripe template; put `MOCKGATEWAY_SLUG` and `MOCKGATEWAY_API_KEY` in `apps/server/.env` and the production env (decided by the owner, 25 Dec 2026: replace Stripe completely, confirm when the buyer returns, no webhook).
- Output: card checkout and wallet deposits paid on MockGateway's page; the order or deposit is made when the buyer returns. Stripe's code, packages, keys, webhook and `POST /api/checkout/release` are gone.
- Check: server tests pass; a real test payment through MockGateway places the order and shows it in My orders.
- Built: `lib/mockgateway.ts` (create a payment, look one up; 503 `payments_off` without the keys; tested). `POST /api/checkout/pay` and `POST /api/wallet/deposits` answer `{ paymentUrl, paymentIntentId }`, with the return address in the buyer's language. New `POST /api/payments/confirm` (`modules/payments/payments.routes.ts`): only the buyer's own payment; succeeded places the order once (or puts the money in the wallet if the stock is gone) or credits the deposit once; declined or canceled releases the hold at once; processing waits. Client: the in-page card form is gone; Pay goes to MockGateway, the result page and the wallet confirm on return. Emails, footer, About and help texts say MockGateway instead of Stripe in all four languages; the 4242 test-card hints are replaced by "choose Payment Succeeded on MockGateway's page". The order email says "Paid by card" (MockGateway gives no card brand). `e2e/sara-checkout.spec.ts` now picks Payment Succeeded on MockGateway's page. Checked on 25 Dec 2026 against the real test gateway (`stripe-ponk6o`), on spare ports beside no dev server: the checkout test passed (Sara paid $250 from the wallet and $846.99 on MockGateway's page, came back, saw SA-10482, and the wallet showed $248.50), and a $5 top-up was credited once though confirmed twice; Sara was then reset. MockGateway's payment page shows its own Stripe-template branding. Then (owner's review, same day): `POST /api/payments/webhook` settles a payment whose buyer never came back. MockGateway's docs give no body shape or signature, so it takes the payment id from the body (a `pi_…` anywhere, or `payment_id`) and looks the payment up on MockGateway; a forged call changes nothing (tested). The result page now says "Checking your payment…" while it asks, and "We couldn't check your payment" with Try again when our server can't reach MockGateway (one retry), and the wallet says the same instead of "did not go through". Checked on 25 Dec 2026 against the owner's dev servers at 390 and 1440 px in English and Persian: payment step, declined result, couldn't-check result, top-up and top-up couldn't-check, none scroll sideways; a Persian payment comes back to `/fa/checkout/result`. Found and fixed there: the wallet's MockGateway note was missing in all four languages. Owner: in MockGateway, create a webhook to `https://dukan-server-pied.vercel.app/api/payments/webhook` (POST, no authentication) and attach it to the gateway.
