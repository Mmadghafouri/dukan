# Phase 6: Live updates

Status: Todo

**Main task:** waiting items move on their own every X seconds, every change reaches the user at once as a notification and a toast, and users can ask to become a seller or an admin.

**Done when:** after checkout, SA-10482's packages move from Paid to Delivered on screen without a refresh, each step raises a notification, and a become-seller request is approved on its own in about 10 seconds.

PRD: Requests and auto-processing, Engagement features (Notification center), Pages (User panel: Requests). Frames: Home states Notifications panel, A v2 · Notifications, Requests, Become a seller; M-Notifications, M-Requests, M-SellApply; E-Shipped, E-Return.

---

### 6.1 Owner · Real-time and job accounts

Status: Done

- Owner: create a Pusher Channels app and an Upstash QStash account; put `PUSHER_APP_ID`, `PUSHER_KEY`, `PUSHER_SECRET`, `PUSHER_CLUSTER`, `QSTASH_TOKEN`, `QSTASH_CURRENT_SIGNING_KEY` and `QSTASH_NEXT_SIGNING_KEY` in `.env`.
- Output: the current free-tier limits written in the PRD open question.
- Check: the open question is ticked.
- Built: Pusher app on the eu cluster and QStash in the EU region; all keys are in `apps/server/.env`, plus `QSTASH_URL`, because an EU account must call its region's address rather than the default. The key names are listed in `.env.example`. The limits are in the PRD open question (ticked on 23 Dec).

### 6.2 Server · Pusher

Status: Done

- Output: `lib/pusher.ts` and `POST /api/realtime/auth` that lets each user join only their own private channel.
- Check: a test refuses another user's channel.
- Built: `lib/pusher.ts` (the client, or none without the `PUSHER_*` keys; `userChannel(id)` is `private-user-<id>`; `pushTo(user, event, data)` never throws) and `modules/realtime`: `POST /api/realtime/auth` takes what pusher-js sends (form-encoded `socket_id` and `channel_name`), needs a signed-in, unblocked user, and signs only `private-user-<their id>`; anything else is 403, and 503 without the keys. Each new notice from 6.3 is now pushed to its owner's channel as a `notification` event, in the same shape the list returns. Tests use fake keys and a stubbed `trigger` (`src/test/setup.ts`), so nothing is sent. Tested: 6 tests (own channel signed with the right signature, another user's channel and other names refused, sign-in and blocked, bad socket id, a new notice pushed and a switched-off one not). The real keys were checked with one event to Pusher (200).

### 6.3 Server · Notifications

Status: Done

- Output: notification model and service (categories Orders, Payments and wallet, Requests and roles, Reviews and questions, Price drops, Promotions, Security, each switchable except Security); `/api/notifications` (list, unread count, mark one or all read, preferences); each new one is pushed through Pusher.
- Check: tests for preferences and for Security always on.
- Built: `modules/notifications`: `Notification` (user, category, kind, data, link, readAt) and `notify(user, kind, data)`, which saves the notice if the user's in-app switch allows it and sends the email copy for Orders, Requests and Security if their email switch allows it; Security always does both. A notice stores its kind and details (e.g. order, package, store, refund), and the website words it in the reader's language (decided by the owner, 23 Dec 2026). The switches live on the user (`notificationPrefs`), with the frame's defaults: all on in the app but Promotions, email on for Orders and Requests. Routes: `GET /api/notifications` (newest first, `unread`, `category`, `before` and `limit` for pages, `unreadCount`, `hasMore`), `POST /api/notifications/{id}/read`, `POST /api/notifications/read-all`, `GET` and `PATCH /api/notifications/preferences` (a Security switch is refused, 400). Raised now by the events that exist (decided by the owner, 23 Dec 2026): order placed, package cancelled (with the refund), return requested, wallet deposit added (once, also when Stripe resends it), new sign-in (password, email code, and Google or Telegram for an account that already existed) and password changed (reset or profile). The order confirmation (5.15) is now the Orders email copy of `order_placed`, so it follows the Orders email switch (decided by the owner, 23 Dec 2026). Changed: a new notice is not pushed live yet; 6.2 adds Pusher and sends each one to the user's channel (marked `shortcut:` in `notify.ts`). Tested: 19 tests (switches, Security always on, which categories email, list, filters, pages, read, events).

### 6.4 Server · Notification emails

Status: Done

- Output: email copies for Security, Orders and Requests when switched on; package shipped (E-Shipped) and return approved (E-Return) emails in the user's language.
- Check: real emails match the frames.
- Built: `modules/notifications/notice-email.ts`, in the user's language (en, fa, ar, ckb; right to left with native digits): E-Shipped (the package's Paid, Checking, Sending, Delivered steps with dates, its items, and the other packages still on their way), E-Return (the item with the return reason, the refund, refunded to the Dukan wallet, and the wallet balance after it), and email copies for a cancelled package, a return request, a new sign-in ("Safari on iPhone", from the browser's user agent) and a changed password. Security emails say they cannot be turned off; the others link to Choose which emails you get. E-Shipped is sent at the Sending step (6.6, `package_sent`) and E-Return at the return's Refunded step (6.7, `return_refunded`). Changed from the frames: no arrival date (no delivery estimate exists yet, as in 5.15), and no "free return label" line on E-Return (there is no label flow). The order email's wordmark said "storeapp"; it now says Dukan like the rest. Found while testing and fixed: a store name with HTML in it was shown as HTML in the email body; values are now escaped on their own. Waiting on: a real send needs `SMTP_USER` and `SMTP_APP_PASSWORD` in `apps/server/.env` (as for 5.15); the rendered E-Shipped, E-Return and sign-in emails were compared with the frames in a browser instead, in English and Persian.
- Checked 24 Dec 2026: real emails sent through Gmail (port 587) arrived in English and Persian; the owner confirmed them.

### 6.5 Server · Job engine

Status: Done

- Output: `lib/qstash.ts` and `jobs/advance.ts`: schedule a step X seconds ahead with a key of item id plus target state; `POST /internal/jobs/advance` checks the QStash signature, re-reads the setting and the item, moves it one step only if auto is on and the state still matches, writes a history entry and schedules the next step; the local QStash server for dev.
- Check: tests for the signature check, the off setting, a changed state and a repeated message; 90% coverage.
- Built: `lib/qstash.ts` (the client, `receiver` for signatures, `jobUrl`) and `jobs/`: `scheduleNext(kind, id, from)` publishes the next step `autoProcessingSeconds` ahead while auto is on, keyed `<kind>-<id>-<target state>` so QStash drops repeats; `POST /internal/jobs/advance` checks the Upstash-Signature against the raw body and its own URL, then `advance` re-reads the setting and the item and moves it only if auto is on and it is still in `from` (`moved`, `off`, `stale`). A repeated message (the item already moved) changes nothing and only re-schedules the next step under the same key, so a step whose scheduling failed is picked up by QStash's retry (`repeat`). Packages are the first item (Paid, Checking, Sending, Delivered, a history entry per step); 6.6 starts them at payment and adds what Delivered does. New env: `QSTASH_DEV` (the local QStash server in development, which the SDK downloads and starts on port 8080) and `SERVER_URL` (the server's public address QStash calls; defaults to http://localhost:4000). Checked end to end on Windows with the local server: a delayed message came back signed and was verified. On Windows the SDK unpacks the server with `tar`, which fails under Git Bash (its tar reads `C:` as a host); under PowerShell, or with the server already cached, it works. Tested: 12 tests (signature missing, wrong key, other URL, changed body, next key accepted; the off setting; a changed state; a repeated message; the last step; a failed schedule retried; bad input); 95% line coverage of `jobs/`.

### 6.6 Server · Packages move on their own

Status: Done

- Output: packages advance Paid, Checking, Sending, Delivered; on Delivered the package gets `deliveredAt` and `earningAvailableAt` (7 real days later), and the earning stays pending; each step notifies the buyer.
- Check: a test runs one package to Delivered and checks the earning is still pending with the right date.

- Built: `jobs/advance.ts` moves packages Paid, Checking, Sending, Delivered; the first step is scheduled when the order is placed (wallet or card), and a scheduling failure never fails the checkout (`startProcessing`; the package waits for a restart or an admin). Delivered sets `deliveredAt` and `earningAvailableAt` (7 days later); the earning stays pending for 6.17. Each step notifies the buyer: `package_checking`, `package_sent` and `package_delivered`; only Sending sends an email, E-Shipped (decided by the owner, 23 Dec 2026). Tested: a placed package scheduled at payment, and one run to Delivered with its dates, its pending earning ($122.55) and the three notices.

### 6.7 Server · Returns are processed

Status: Done

- Output: return requests advance Pending, Approved, Refunded; the refund (what was paid: items + shipping − discount share) goes to the wallet, and the seller's pending earning, the commission and the platform's discount cost share are reversed. A rejected request lets the earning move on.
- Check: ledger tests for the reversal and the rejected case.

- Built: return requests move Pending → Approved → Refunded (job kind `return`, keyed by the package id), started when the buyer asks. Approved notifies in-app only (`return_approved`); Refunded moves the money in one transaction and sends the E-Return email (`return_refunded`), so the email's wallet balance is the one after the refund (decided by the owner, 23 Dec 2026). The refund and reversals are the same as a cancel's (`reverseMoney`, now shared by both); the items are not restocked (decided by the owner, 23 Dec 2026). The package becomes Returned. `rejectReturn(id, reason)` (for the admin, phase 9) puts the package back to Delivered with the reason and moves no money, so 6.17 releases the earning. The order detail now shows the request's `status` and `rejectReason`. Changed from the plan: a package can have one return request; after a rejection another is refused (409 `not_returnable`). Tested: the full run with every wallet and the ledger rebuilt, a repeated Refunded message refunds once, and the rejected case.

### 6.8 Server · Restart waiting items

Status: Done

- Output: a service that schedules every waiting item once when auto-processing is turned back on (the switch itself comes in phase 9).
- Check: a test with items left waiting while auto was off.

- Built: `restartWaiting()` in `jobs/advance.ts` schedules the next step of every waiting package, return and seller request once, for phase 9's switch to call. A restart uses its own key (`…-r<time>`): QStash drops a key it saw in the last 10 minutes, and the step's last message may have fired, and done nothing, while auto was off. A message still on its way is harmless: the second finds the step done. Tested: a paid package, a delivered one (skipped), an approved return and a pending seller request left waiting while off; three scheduled, each under a restart key.

### 6.9 Server · Become a seller

Status: Done

- Output: seller request model and `/api/requests/seller` as multipart form data (store name 3 to 40, logo, description 20 to 160, up to 3 categories, contact and city, identity type and number, front and back photos checked as JPEG or PNG under 5 MB and then discarded, storing only `identityProvided` and the number's last 4 characters, payout IBAN); open to any account without a store, Super-admins included; one open request at a time; auto-approval creates the store and adds the Seller role; a rejection keeps its reason and allows a new request.
- Check: tests for every rule, including no store link field and that no identity file is stored.

- Built: `modules/requests`: `SellerRequest` and `POST /api/requests/seller` (multipart, read with the platform's FormData, no new dependency) with every field of the five parts (decided by the owner, 23 Dec 2026): name, logo (JPEG, PNG or WebP, kept in Blob), description, 1 to 3 known categories, condition (new, used, both), starting size (1-20, 21-100, 100+), contact email and phone (10+ digits), country (IQ, IR, TR) and city, ID type (national ID or passport), number, front and back (JPEG or PNG under 5 MB, checked and never stored: only `identity.provided` and the number's last 4 are kept), account holder, bank (Rafidain, Rasheed, Trade Bank of Iraq, Kurdistan International), IBAN (IQ, 23 characters) and the terms box. 409 `has_store` for an account with a store, 409 `request_open` while one is pending (also a unique index); Super-admins may send one. Auto-approval (job kind `seller_request`) opens the store in one transaction, its link made from the name, its description in the sender's language, and adds the Seller role, then notifies `seller_approved` with an email in the four languages. `GET /api/requests/seller` returns the latest request (status, reject reason, history) for 6.15. Tested: 10 tests (a full request with no identity file and no link field, approval, one open request, Super-admin and store owner, a rejection's reason and a new request, every field's error, categories, the files, a non-form body and a visitor).

### 6.10 Server · Become an admin

Status: Done

- Output: `/api/requests/admin` with a 20 to 300 character reason; one open request at a time; refused for someone already a Super-admin; follows auto-processing (Pending → Approved after one step) and approval adds the Super-admin role; waits for a Super-admin while auto is off.
- Check: tests for auto-approval, waiting while off, and the refusals.

- Built: `AdminRequest` (reason 20 to 300, status, history, reject reason; one open request per account, also a unique index) and `POST` / `GET /api/requests/admin` (send; the latest request with its status). 409 `already_admin` for a Super-admin, 409 `request_open` while one is pending. Job kind `admin_request`: Pending → Approved after one step adds the Super-admin role in one transaction and notifies `admin_approved` (Requests and roles, in the app only: no email copy was designed for it; it opens `/admin`). While auto is off it waits and `restartWaiting()` picks it up. Tested: 4 tests (auto-approval with the role, the notice and a repeated message; waiting while off and the restart; a second open request, a Super-admin, a too short and too long reason and a visitor; a rejection and a new request).

### 6.11 Client · Real-time updates

Status: Done

- Output: `lib/pusher.ts` joins the user's private channel; events refresh the matching queries and show a toast.
- Check: a status change on the server shows on screen without a refresh.

- Built: `lib/pusher.ts` (one connection, or none without `NEXT_PUBLIC_PUSHER_KEY`; private channels signed through `fetchWithRefresh`, so an expired access cookie is refreshed first) and `LiveUpdates` in the providers: it joins `private-user-<id>` once signed in; each `notification` refreshes the notifications and what its category changes (Orders: orders and wallet; Payments: wallet; Requests: account and requests) and shows a toast with Open (green for delivered, refunded, approved and deposits; navy for the rest). Changed from the plan: the server now also sends a silent `changed` event when the user switched a category off in the app, so open screens still update without a notice. New env: `NEXT_PUBLIC_PUSHER_KEY` and `NEXT_PUBLIC_PUSHER_CLUSTER` (the server's public key and cluster). Checked live: SA-10482's notices, the wallet ($248.50) and the Orders count arrived without a refresh.

### 6.12 Client · Notifications

Status: Done

- Output: the bell dropdown (five latest, All and Unread, Mark all as read, See all) on every page's header; `/account/notifications` with settings; the mobile Notifications screen.
- Check: matches the Notifications panel, A v2 · Notifications and M-Notifications.

- Built: the bell in the desktop header (A v2 · Home, notifications open: five latest, All and Unread with the count, Mark all as read, See all, the caught-up state) and on mobile a bell with a red dot that opens the screen; `/account/notifications` (desktop and M-Notifications): All, Unread and the seven categories, rows that mark themselves read and open their link, Show more pages, and What we send you with in-app and email switches (Security always on; others Not sent). The side menu has Notifications with the unread count. Each notice is worded on the website from its kind and details in en, fa, ar and ckb, with how long ago. Changed from the frames: the Payments icon tile is green, not cream (owner rule: no cream fills); the switches are the house switch (ink), not the frame's red one; on mobile Settings scrolls to the switches on the same page. Tested: every kind in every language fills all its values, and the time words.

### 6.13 Client · Live package timeline

Status: Done

- Output: order detail's four-step timeline moves live, with the note "Updates automatically every 10 s (demo mode)" or "Waiting for an admin".
- Check: watching SA-10482 shows each step arrive without a refresh.

- Built: under a package still moving (Paid, Checking, Sending) the order page says "Updates automatically every 10 s (demo mode)" (the admin's interval) or "Waiting for an admin" when auto-processing is off; `/api/settings/public` now gives `autoProcessing` and `autoProcessingSeconds`. The steps move through 6.11's refresh. Checked live: SA-10482 placed by card and wallet, each package's Checking, Sending and Delivered arrived on the open page with a toast each, without a refresh.

### 6.14 Client · Requests page

Status: Done

- Output: `/account/requests` with the Become an admin form and live status; Become an admin links in the side menu and the Admin access tile on the overview.
- Check: matches A v2 · Requests and M-Requests (status says Not sent until sent).

- Built: `/account/requests` (desktop and M-Requests) with two cards. Become an admin: Not sent with the three perks, the reason (20 to 300 characters, with a counter) and Send request; once sent, Sent, In review and Approved move live (LiveUpdates refreshes the request and the account), with the note "approved on its own in about 10 s in demo mode" or "Waiting for an admin" when auto-processing is off; a Super-admin sees Approved and Open admin panel; a rejected request shows its reason and the form again. Become a seller (included, decided by the owner, 23 Dec 2026): Not sent with Start your request (to `/account/sell`), or the request's live steps with its store name, fee, categories, contact and location, and Open seller panel once approved. The side menu has Requests, and a second card with Become a seller (or Seller panel) and Become an admin (or Admin panel); the overview has an Admin access tile with the request's status. `GET /api/requests/seller` now also returns the categories (slugs), contact and location. Changed from the frames: no Withdraw request (the server has none, and a request is decided in about 10 s; decided by the owner, 23 Dec 2026); the note says the request follows auto-processing, not "never approved automatically" (6.10 approves it on its own). Checked live: an admin request sent at 1440 px moved to Approved about 10 s later without a refresh, and the menu switched to Admin panel; English and Persian at 1440, 390 and 320 px with no sideways scroll.

### 6.15 Client · Become a seller

Status: Done

- Output: `/account/sell` in five parts with done markers (desktop) and as steps with a progress bar (mobile); the Identity part says "Demo: documents are checked and not kept"; Send lists every missing item; then Request sent with Sent, In review and Approved moving live.
- Check: matches A v2 · Become a seller and M-SellApply.

- Built: `/account/sell` (breadcrumb Home / Account / Requests / Become a seller). Desktop: the five parts with a done marker each and "n of 5 parts done"; mobile: one part per step with the red progress bar and a Continue bar that checks the step (and lists its missing items). The logo and both ID sides are picked as files (checked under 5 MB here, sniffed on the server); the Identity part says "Demo: documents are checked and not kept". Send lists every missing item in the red box; then Request sent with Sent, In review and Approved moving live, and "Your store is open" with Open seller panel once approved. A rejected request's reason shows above a new form. The form's checks (`modules/requests/sell-form.ts`) match the server's rules. Changed from the frames: no Save draft (decided by the owner, 23 Dec 2026); categories are the catalog's top-level ones, so the server now takes category slugs instead of ids; the fees box says earnings are released 7 days after delivery, not "1 to 2 days to reach your bank". Checked live: the mobile steps in English at 390 px, the full form and its error box in Persian at 1440 px, a request sent and approved on its own about 13 s later on the open page. Tested: the form check (complete form, and each missing item with its part).

### 6.16 Server · Nightly demo reset

Status: Done

- Output: `jobs/demo-reset.ts` at `POST /internal/jobs/demo-reset` (QStash signature checked), called by a QStash schedule at 03:00 UTC. It restores seeded offers' stock and prices and the demo accounts to their seed state (Sara: $498.50, 3-item cart, Erbil address), deletes orders seeded accounts placed that day, deletes visitor accounts inactive for 7 days with everything they own (store, offers, wallets, ledger entries, content), removes their offers from other carts and lists, and rebuilds platform revenue from the remaining ledger. Admin settings are not reset. Packages in other people's orders keep their snapshots.
- Check: a test with an active visitor, an inactive visitor whose store sold to Sara, and a changed seed price; running it twice gives the same result.

- Built: `jobs/demo-reset.ts` at `POST /internal/jobs/demo-reset` (QStash signature checked; a schedule's empty body is accepted). In order, each step safe to run again: the seeded accounts' orders are undone everywhere (stock back, their ledger entries deleted from every wallet and the wallets rebuilt, code uses given back; `seed/undo-orders.ts`, now shared with the end-to-end reset), with their notifications and requests; visitors with no activity for 7 days (`lastActiveAt`, else the sign-up date) are deleted one per transaction with their store, its offers (also out of other carts), both wallets and their entries, cart, addresses, notifications, sessions, codes and requests; then `seedDemoAccounts`, `seedCatalog` and `seedCheckout` put the demo accounts, the seeded offers' stock and prices and Sara's $498.50, cart and addresses back; then the platform's revenue is rebuilt from the remaining ledger. Decided by the owner, 23 Dec 2026: the seeded stores' wallets lose only the entries of the orders the reset deletes, so sales to visitors still around keep their pending money; a deleted visitor's own orders stay for the sellers who sent them; if a buyer later cancels or returns a package from a deleted store, the platform pays the earning back (`reverseMoney`). `pnpm --filter server jobs:schedule` creates or updates both QStash schedules (reset at 03:00 UTC, release hourly) on the deployed server (subtask 10.2); it refuses to run against the local QStash server or a localhost `SERVER_URL`, where schedules cannot work. The Owner admin's account is not touched. Tested: the full reset through the signed route (seed price changed, Sara buying from an inactive visitor's store, an active visitor keeping her order with the deleted store's snapshot and losing its offer from her cart, every wallet equal to its entries, the run repeated with the same result) and an unsigned call.

### 6.17 Server · Release seller earnings

Status: Done

- Output: `jobs/release-earnings.ts` at `POST /internal/jobs/release-earnings` on an hourly QStash schedule: moves each pending earning whose `earningAvailableAt` has passed and that has no open return request to available, with ledger entries and a notification to the seller.
- Check: tests for a due earning, one not yet due and one with an open return.

- Built: `jobs/release-earnings.ts` at `POST /internal/jobs/release-earnings` (QStash signature checked, hourly schedule from `jobs:schedule`): each Delivered package whose `earningAvailableAt` has passed and that has no `earningReleasedAt` moves its earning from pending to available in one transaction (two ledger entries on the seller's wallet) and is marked `earningReleasedAt`, so a second run does nothing; an open return keeps the package in Return requested, so it waits, and a rejected one lets it move. Dukan's own packages are skipped, and so is a store the demo reset deleted. The seller's owner gets `earning_released` (Payments and wallet, opens `/seller/wallet`), worded in the four languages. Tested: a due earning released once with its entries and notice, one not yet due, one with an open return released after the rejection, and a deleted store skipped with the platform paying back its return.
