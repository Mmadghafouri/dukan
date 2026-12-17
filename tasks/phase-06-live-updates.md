# Phase 6: Live updates

Status: Todo

**Main task:** waiting items move on their own every X seconds, every change reaches the user at once as a notification and a toast, and users can ask to become a seller or an admin.

**Done when:** after checkout, SA-10482's packages move from Paid to Delivered on screen without a refresh, each step raises a notification, and a become-seller request is approved on its own in about 10 seconds.

PRD: Requests and auto-processing, Engagement features (Notification center), Pages (User panel: Requests). Frames: Home states Notifications panel, A v2 · Notifications, Requests, Become a seller; M-Notifications, M-Requests, M-SellApply; E-Shipped, E-Return.

---

### 6.1 Owner · Real-time and job accounts

Status: Todo

- Owner: create a Pusher Channels app and an Upstash QStash account; put `PUSHER_APP_ID`, `PUSHER_KEY`, `PUSHER_SECRET`, `PUSHER_CLUSTER`, `QSTASH_TOKEN`, `QSTASH_CURRENT_SIGNING_KEY` and `QSTASH_NEXT_SIGNING_KEY` in `.env`.
- Output: the current free-tier limits written in the PRD open question.
- Check: the open question is ticked.

### 6.2 Server · Pusher

Status: Todo

- Output: `lib/pusher.ts` and `POST /api/realtime/auth` that lets each user join only their own private channel.
- Check: a test refuses another user's channel.

### 6.3 Server · Notifications

Status: Todo

- Output: notification model and service (categories Orders, Payments and wallet, Requests and roles, Reviews and questions, Price drops, Promotions, Security, each switchable except Security); `/api/notifications` (list, unread count, mark one or all read, preferences); each new one is pushed through Pusher.
- Check: tests for preferences and for Security always on.

### 6.4 Server · Notification emails

Status: Todo

- Output: email copies for Security, Orders and Requests when switched on; package shipped (E-Shipped) and return approved (E-Return) emails in the user's language.
- Check: real emails match the frames.

### 6.5 Server · Job engine

Status: Todo

- Output: `lib/qstash.ts` and `jobs/advance.ts`: schedule a step X seconds ahead with a key of item id plus target state; `POST /internal/jobs/advance` checks the QStash signature, re-reads the setting and the item, moves it one step only if auto is on and the state still matches, writes a history entry and schedules the next step; the local QStash server for dev.
- Check: tests for the signature check, the off setting, a changed state and a repeated message; 90% coverage.

### 6.6 Server · Packages move on their own

Status: Todo

- Output: packages advance Paid, Checking, Sending, Delivered; on Delivered the package gets `deliveredAt` and `earningAvailableAt` (7 real days later), and the earning stays pending; each step notifies the buyer.
- Check: a test runs one package to Delivered and checks the earning is still pending with the right date.

### 6.7 Server · Returns are processed

Status: Todo

- Output: return requests advance Pending, Approved, Refunded; the refund (what was paid: items + shipping − discount share) goes to the wallet, and the seller's pending earning, the commission and the platform's discount cost share are reversed. A rejected request lets the earning move on.
- Check: ledger tests for the reversal and the rejected case.

### 6.8 Server · Restart waiting items

Status: Todo

- Output: a service that schedules every waiting item once when auto-processing is turned back on (the switch itself comes in phase 9).
- Check: a test with items left waiting while auto was off.

### 6.9 Server · Become a seller

Status: Todo

- Output: seller request model and `/api/requests/seller` as multipart form data (store name 3 to 40, logo, description 20 to 160, up to 3 categories, contact and city, identity type and number, front and back photos checked as JPEG or PNG under 5 MB and then discarded, storing only `identityProvided` and the number's last 4 characters, payout IBAN); open to any account without a store, Super-admins included; one open request at a time; auto-approval creates the store and adds the Seller role; a rejection keeps its reason and allows a new request.
- Check: tests for every rule, including no store link field and that no identity file is stored.

### 6.10 Server · Become an admin

Status: Todo

- Output: `/api/requests/admin` with a 20 to 300 character reason; one open request at a time; refused for someone already a Super-admin; follows auto-processing (Pending → Approved after one step) and approval adds the Super-admin role; waits for a Super-admin while auto is off.
- Check: tests for auto-approval, waiting while off, and the refusals.

### 6.11 Client · Real-time updates

Status: Todo

- Output: `lib/pusher.ts` joins the user's private channel; events refresh the matching queries and show a toast.
- Check: a status change on the server shows on screen without a refresh.

### 6.12 Client · Notifications

Status: Todo

- Output: the bell dropdown (five latest, All and Unread, Mark all as read, See all) on every page's header; `/account/notifications` with settings; the mobile Notifications screen.
- Check: matches the Notifications panel, A v2 · Notifications and M-Notifications.

### 6.13 Client · Live package timeline

Status: Todo

- Output: order detail's four-step timeline moves live, with the note "Updates automatically every 10 s (demo mode)" or "Waiting for an admin".
- Check: watching SA-10482 shows each step arrive without a refresh.

### 6.14 Client · Requests page

Status: Todo

- Output: `/account/requests` with the Become an admin form and live status; Become an admin links in the side menu and the Admin access tile on the overview.
- Check: matches A v2 · Requests and M-Requests (status says Not sent until sent).

### 6.15 Client · Become a seller

Status: Todo

- Output: `/account/sell` in five parts with done markers (desktop) and as steps with a progress bar (mobile); the Identity part says "Demo: documents are checked and not kept"; Send lists every missing item; then Request sent with Sent, In review and Approved moving live.
- Check: matches A v2 · Become a seller and M-SellApply.

### 6.16 Server · Nightly demo reset

Status: Todo

- Output: `jobs/demo-reset.ts` at `POST /internal/jobs/demo-reset` (QStash signature checked), called by a QStash schedule at 03:00 UTC. It restores seeded offers' stock and prices and the demo accounts to their seed state (Sara: $498.50, 3-item cart, Erbil address), deletes orders seeded accounts placed that day, deletes visitor accounts inactive for 7 days with everything they own (store, offers, wallets, ledger entries, content), removes their offers from other carts and lists, and rebuilds platform revenue from the remaining ledger. Admin settings are not reset. Packages in other people's orders keep their snapshots.
- Check: a test with an active visitor, an inactive visitor whose store sold to Sara, and a changed seed price; running it twice gives the same result.

### 6.17 Server · Release seller earnings

Status: Todo

- Output: `jobs/release-earnings.ts` at `POST /internal/jobs/release-earnings` on an hourly QStash schedule: moves each pending earning whose `earningAvailableAt` has passed and that has no open return request to available, with ledger entries and a notification to the seller.
- Check: tests for a due earning, one not yet due and one with an open return.
