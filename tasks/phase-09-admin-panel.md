# Phase 9: Admin panel

Status: In progress

**Main task:** the Super-admin runs the marketplace: catalog, orders, users, requests, money, discount codes, moderation, home page content and settings.

**Done when:** with auto-processing off, the Super-admin approves a pending product by merging it, moves SA-10482 a step by hand, approves an admin request, adds a requested category in four languages and changes the commission, on desktop and mobile.

PRD: Roles and permissions, Requests and auto-processing (Settings), Marketplace money (Ledger, Discount codes), Pages (Admin panel). Frames: the desktop admin row (A2-Admin-_, 14 screens) and the mobile admin row (M-Admin-_, 14 screens).

---

### 9.1 Server · Admin access and dashboard

Status: Done

- Output: Super-admin guard on `/api/admin/*`; an `assertNotProtected` check refuses (403 `protected_account`) any action on the Owner admin or a seeded account; `/api/admin/dashboard` (revenue, commission, orders by status, new users and sellers, 30-day chart, waiting counts, today's free-tier usage).
- Check: tests for the guard and for each protected-account refusal.
- Built: the usage figures come from the app's own counters (Pusher messages, QStash messages, Gmail sends, DeepL characters, bytes uploaded to Blob) and MongoDB's own size. Pusher's open connections are not counted: that needs Pusher's channel API. QStash's limit is the PRD's 1,000 a day, Blob's is 1 GB.

### 9.2 Server · Settings

Status: Done

- Output: `PATCH /api/admin/settings` (auto on or off, interval 5 to 3,600 s, commission 0% to 30%, shipping fee and free threshold) with a change history; turning auto on calls the restart service from 6.8.
- Check: tests for every limit and the restart.

### 9.3 Server · All products

Status: Done

- Output: `/api/admin/products` with search, status (All, Live, No offers, Hidden), edit and hide or show.
- Check: tests for each.
- Built: hiding sets a new product status, Hidden, so every storefront query (which shows only Live) leaves the product out with no other change. Its seller still sees it as Live until the seller page gets a Hidden label.

### 9.4 Server · Pending products

Status: Done

- Output: `/api/admin/products/pending` with likely duplicates and their differences; approve, reject with a reason, or merge (moves the seller's offer onto the existing product).
- Check: tests for the merge moving the offer.
- Built: rejecting and merging send the seller no notification yet (no notice kinds exist for them; adding them needs client copy in four languages). Approving sends the existing Product live notice.

### 9.5 Server · Categories and brands

Status: Done

- Output: create, edit, move and remove categories (names in all four languages, product type, icon) and brands (with on/off).
- Check: tests for each.
- Built: a category's type changes, and a category is removed, only while it holds no products (and, for removal, no categories under it). A brand switched off is left out of `/api/brands`; its products stay.

### 9.6 Server · Product types

Status: Done

- Output: create and edit types and fields; refuse an empty or duplicate name and a choice field with fewer than 2 choices; removing a field hides it.
- Check: tests for each rule.

### 9.7 Server · Orders

Status: Done

- Output: `/api/admin/orders` with search by order, buyer or seller and status filters; an order page with manual next step for each package, cancel and refund, and an activity log.
- Check: tests for manual steps with auto off.
- Built: an admin cancels with the buyer's rule (Paid or Checking) and refunds part or all of any other package, with a reason (returned, damaged, goodwill); the refund comes out of the seller's earning, pending or available. Each package step records who made it, for the activity log.

### 9.8 Server · Users and sellers

Status: Done

- Output: `/api/admin/users` with search and type filter, detail, password reset link, block and unblock with a reason, remove the Super-admin role; Super-admins can manage each other, except the Owner admin and seeded accounts; blocking revokes the person's sessions.
- Check: tests for blocking, that a blocked user cannot sign in, a Super-admin demoting another, and the protected refusals.
- Built: the type filter's Buyers are people who are neither Seller nor Super-admin. The password reset link sends the same 6-digit reset code email as Forgot password (the app signs in with codes, not links). An admin cannot block or demote their own account (409 `own_account`).

### 9.9 Server · Requests

Status: Done

- Output: `/api/admin/requests` for seller, admin, new category, return and withdrawal requests, with approve and reject; admin requests need a person only while auto-processing is off, and approving one makes a Super-admin; new category requests always need a person, and approving one adds it with four names.
- Check: tests for each request type.
- Built: approving a return approves and refunds it in one step (the button reads Refund). A new category is added through its own route with the category form (`/api/admin/requests/category/{id}/add`). Rejecting a withdrawal puts the money back in the available balance. Every rejection, and an added category, now notifies the person in the app, with an email for the Requests and Orders ones (new notice kinds in four languages, decided by the owner on 24 Dec).

### 9.10 Server · Finance

Status: Done

- Output: `/api/admin/finance` with the platform ledger (type filters), commission by seller and discount-code cost.
- Check: totals equal the ledger.
- Built: every figure is a sum of ledger entries, except sales, which come from the sold packages' item totals (card payments never enter a wallet). Commission by seller and discount cost by code add up to their figures.

### 9.11 Server · Discount codes admin

Status: Done

- Output: create, edit and pause discount codes, with usage counts.
- Check: tests for the form rules.
- Built: scopes are those of the model (whole cart, category, product, seller); the design's "Used items" scope does not exist yet. A code's cost comes from the platform's ledger, the same sum as Finance.

### 9.12 Server · Moderation

Status: Done

- Output: reported reviews and questions with Hide and warn, Hide, Keep; recently hidden with Restore.
- Check: tests for each action.
- Built: every action dismisses the post's reports; the hidden reason is the reason reporters gave most. Hide and warn sends a `post_warned` notice and email (always sent, like Security). The automatic checks on the Moderation frame (links, blocked words, review photos) are not built: they are not in this Output.

### 9.13 Server · Home page content

Status: Done

- Output: edit slides and sections (order, on/off) and flash deals, then Publish.
- Check: Home shows the published version.
- Built: changes are saved as a draft document (the whole page in one `PUT`); Publish copies it over the live page. Switched-off slides and sections stay in the editor and leave the home page. Slide titles are written in the admin's language, like other admin texts.

### 9.14 Client · Admin layout

Status: Done

- Output: `/admin` layout with the side menu and counts (desktop) and the mobile admin screens (not linked from the Account tab).
- Check: matches the admin side menu on desktop and the mobile admin header.
- Built: the side menu's counts are those the dashboard API gives today (Catalog: pending products, Orders, Requests: everything waiting). Users and sellers, Discount codes and Moderation get their counts with 9.20, 9.23 and 9.24, whose APIs are in PR #24; their menu links lead nowhere until those pages exist.

### 9.15 Client · Dashboard

Status: Done

- Output: auto-processing status, dark sales card, figures, Needs you, packages by status, usage bars (amber at 70%, red at 90%).
- Check: matches the admin Dashboard frames, desktop and mobile.
- Built: the mobile figure the frame calls Discount cost shows waiting refunds instead, because discount cost comes from the 9.10 finance API (PR #24); swap it once that is merged. Usage tiles name each service in the page's language.

### 9.16 Client · Settings

Status: Done

- Output: the settings form with live examples, limits, a Save bar and history; "Always waits for you" lists only new category requests.
- Check: matches the admin Settings frames, desktop and mobile.
- Built: the interval is chosen from 5, 10, 30 and 60 s (plus the saved value when it is another); the server takes 5 to 3,600 s.

### 9.17 Client · All products and Pending products

Status: Done

- Output: both Catalog pages with the shared section links; the comparison table uses the main table style with grey Differs tags.
- Check: matches the All products and Pending products frames, desktop and mobile.
- Built: the Pending page has no Approved today and Rejected today chips and no Undo, because the API keeps neither; the reject reasons fill the message, which the seller sees.

### 9.18 Client · Categories, brands and product types

Status: Done

- Output: the other two Catalog pages.
- Check: matches the Categories and brands and Product types frames, desktop and mobile.
- Built: a category has no Filters on its product list and no Show in the categories menu switch, because the API has neither. A brand's categories are picked from the top-level ones.

### 9.19 Client · Orders

Status: Done

- Output: orders list and order page with the four-step bar, manual actions and inline confirmations.
- Check: matches the admin Orders and Order SA-10482 frames, desktop and mobile.
- Built: there is no See it as the buyer link: the buyer's order page only opens for the buyer. Fixed a server bug found here: an order whose packages were saved before refunds existed failed to open (500); a test covers it.

### 9.20 Client · Users and sellers

Status: Done

- Output: the list with expanding cards (Account, Access, Actions) and block with a reason.
- Check: matches the admin Users and sellers frames, desktop and mobile.
- Built: the open card also has Remove Super-admin for another admin who isn't protected, because the 9.8 API has it. The Owner admin and demo accounts show why they can't be changed instead of actions. A block reason is picked from the frame's list, and Other takes a written reason. The admin's own account has no Block. The side menu counts accounts, and the Activity line shows orders and spending (the API has no sales count or rating for sellers). Server: each row's store now carries its id, for the discount-code seller picker.

### 9.21 Client · Requests

Status: Done

- Output: Waiting and Handled, type chips, Make Super-admin, Add category.
- Check: matches the admin Requests frames, desktop and mobile (10 requests in the seed).
- Built: Add category opens the category form inline, with the seller's name filled in its language, and adds it through the request's own route. Reject asks for the reason the person sees (the API requires one). There are no RQ- numbers (requests have no number), no bank account digits, and no Undo, because the API has none of them. The seed has no requests (and no reports), so the 10-request check was replaced by sample data served to the page in the browser; seeding them is left for later.

### 9.22 Client · Finance

Status: Done

- Output: four figures, where the money went, commission by seller, the ledger.
- Check: matches the admin Finance frames, desktop and mobile.
- Built: figures are all-time, because the API has no date range. Server: the finance API now also returns what was paid out to sellers and how many withdrawals (paidOutCents, paidOut), for the Paid to sellers figure (decided by the owner on 24 Dec). Waiting payouts comes from the dashboard API. There is no Export CSV button. The mobile dashboard's figure the frame calls Discount cost now shows it (the 9.15 swap).

### 9.23 Client · Discount codes

Status: Done

- Output: the New code form, usage bars and pause switches.
- Check: matches the admin Discount codes frames, desktop and mobile.
- Built: the form covers every API field; a category is picked from a list and a product or seller by search. Server: each row of /api/admin/products now carries its id (decided by the owner on 24 Dec). The mobile form has only code, type and amount, as in the frame. Paused uses the amber waiting colour. The side menu counts active codes.

### 9.24 Client · Moderation

Status: Done

- Output: reports, automatic checks and recently hidden.
- Check: matches the admin Moderation frames, desktop and mobile.
- Built: the Automatic checks box is left out, because the server has no such checks (decided by the owner on 24 Dec); it can be its own subtask. Reports and Hidden recently are built, with Unhide. There is no Undo, and no buyer badge, because the API has neither. The side menu shows the reports count in red.

### 9.25 Client · Home page content

Status: Done

- Output: slides and sections with move up, move down and on/off, flash deals, and a Publish bar.
- Check: matches the admin Home page content frames, desktop and mobile.
- Built: every change saves the draft at once (the whole page, as the API takes it), and Publish makes it live; a reload keeps unpublished changes. Slides can be added (product by search, with a title), retitled, moved and switched; deals can be added and removed. Slides show their number instead of a picture, and deals show no price or seller, because the API gives neither. The flash deals end time and slide dates can't be edited (the API has no slide dates).

### 9.26 Owner + Server · Real photos

Status: Done

- Owner: choose where the photos come from (AI-generated shots, free-licence stock with logos removed, or your own); the brands are made up (Nova, Aurel, Lumo), so photos must not show real brands.
- Changed (owner, 24 Dec): photos come from each brand's own website, and the catalog is all real products. The 48 made-up products were renamed in place to real ones (same records, options and prices, so SA-10482, carts and reservations stay valid; the Nova X12 Pro is now the iPhone 16 Pro). Real products whose brand site refuses downloads were swapped for products from brands that allow them. Books and Toys & Kids were removed; the catalog has 217 products (22 more sport and fashion and 5 lighting added on 25 Dec).
- Built: 217 photos, background removed, 800 × 1000 WebP in the client's `public/products/` (not Vercel Blob yet); a seed product names its photo with `photo`. Checked on 25 Dec on the dev server: home, a department, lighting, search and three product pages at 390, 768 and 1440 px in English and Persian, with no sideways scroll, no broken photos and no drawings; the home category row has 8 tiles.
- Output: every picture the site shows from the seed, product and variant photos, category pictures and store logos, replaced by real, good-quality photos with a transparent background, uploaded to Vercel Blob; the seed points at them instead of the drawings.
- Check: no seeded product, variant, category or store shows a drawing; each photo has a transparent background; the pages still match their frames, in English and Persian.
