# Phase 8: Seller panel

Status: In progress

**Main task:** a seller runs their store: adds offers to catalog products, submits new products, handles packages, withdraws earnings and answers buyers.

**Done when:** Karimi Tech adds an offer to an existing product, submits a new product that goes live on its own, marks a package as sent, and withdraws $20 or more, on desktop and mobile.

PRD: Catalog model (Avoiding duplicates, Content language), Marketplace money (Wallets), Pages (Seller panel). Frames: A v2 · Seller dashboard, Offers, My products, Packages, Wallet, Questions, Reviews, Store profile; M-Sell-* (8 screens).

---

### 8.1 Owner · Translation service

Status: Done

- Owner: confirm DeepL Free (and a fallback for Sorani Kurdish), create the account and put `DEEPL_API_KEY` in `.env`.
- Output: the PRD open question is ticked.
- Check: the decision is written in the PRD.
- Done 23 Dec: DeepL API Free (1,000,000 characters a month). A live test translated English, Persian, Arabic and Sorani Kurdish both ways, so no Kurdish fallback; PRD rev 182.

### 8.2 Server · Translation on save

Status: Done

- Output: `lib/translate.ts` translates titles, descriptions and Translated text fields from the writer's panel language (stored as `source`) into the other three when saved; numbers and units are never translated; an edited translation is marked `edited` and kept until the editor chooses Re-translate.
- Check: tests with a mocked client; one real call works.
- Built: a save hook on every translated text field translates it when its source language is saved new or changed, skipping languages fixed by hand (`edited`) and those given in the same save (the seed's). A product's translated details (`values`) get their empty languages filled on save. `retranslate()` is the editor's Re-translate. Without `DEEPL_API_KEY`, or when DeepL fails, the text stays as written and pages fall back to English. Routes must save documents (not `updateOne`) for the hook to run, and add a language to `edited` when an editor fixes it.

### 8.3 Server · Seller dashboard

Status: Done

- Output: `/api/seller/dashboard` (sales, packages to handle, pending and available earnings, commission this month, last 30 days by day), Seller role required.
- Check: tests with Karimi Tech's seed data.
- Built: `GET /api/seller/dashboard`: this month's sales and commission (UTC, cancelled and returned packages left out), Paid and Checking counts, the wallet's available and pending money, and 30 days of sales by day. The seed now has Karimi Tech (Sara's store, Erbil) with 8 offers and 13 sales to Ali, Lena and Omar over the last 27 days (3 to handle, 2 on the way, 3 delivered inside the return window, 5 with their earning available), rebuilt by the nightly reset (owner, 23 Dec). All seller routes need a signed-in Seller who owns a store.

### 8.4 Server · Offers

Status: Done

- Output: `/api/seller/offers`: search the catalog by name, brand or barcode; add an offer to a variant; edit price, stock, condition, handling time and warranty; pause; used offers with their own photos and note.
- Check: tests for each, and that a seller cannot edit another store's offer.
- Note: every add, edit, pause or delete calls `recordPrices()` (7.15) in its transaction, so the price history follows; a deleted offer is passed before it is deleted.
- Built: list, catalog search (name in any language, brand, or a version's barcode, which versions can now hold), add and edit; an edit covers condition and pause. A store has one offer per version, condition and grade (`offer_exists`). Notes are translated on save. Karimi Tech's seeded offers cost a little more than each product's best price, so buy boxes and the home banners' seller counts stay as they were. No delete: pausing takes an offer off sale.

### 8.5 Server · Price-drop alerts

Status: Done

- Output: when an offer's price drops, people with that product in a list get a Price drops notification.
- Check: a test with a saved product.
- Built: when a seller's edit lowers a product's best new or used price, everyone with it in a list gets a `price_drop` notification in their language (old and new price). Price rises, and sales that sell out an offer, send nothing.

### 8.6 Server · Submit a product

Status: Done

- Output: `/api/seller/products`: submit a new product (category, title, photos, the type's fields) as pending, with likely duplicates stored; auto-processing moves it to live; status list (pending, live, rejected with reason, merged).
- Check: tests for required fields and auto-approval.
- Built: `POST /api/seller/products` checks the category type's fields; for each variant field the seller picks one or more values and every combination becomes a version (owner, 23 Dec), up to 50. Likely duplicates (same brand, at least half the title's words shared) are stored for the admin's review. Auto-processing moves it Pending → Live and sends `product_live`. A barcode is only taken for a single-version product. `GET` lists the seller's products with their status.

### 8.7 Server · Ask for a new category

Status: Done

- Output: `/api/requests/category` (name 2 to 40, where it goes, what will be listed); never approved automatically.
- Check: a test that it waits for an admin.
- Built: a seller with a store sends name, optional parent category and what they will list; it stays Pending until an admin acts (phase 9).

### 8.8 Server · Seller packages

Status: Done

- Output: `/api/seller/packages` with To handle, On the way and Done; mark Checking and Sending by hand.
- Check: tests for allowed steps only.
- Built: tabs To handle (Paid, Checking), On the way (Sending) and Done (Delivered, Return requested, Returned, Cancelled), with counts, labels like PK-10460-1, the buyer as "Ali H." and the city. `POST /api/seller/packages/:id/status` only allows Paid → Checking → Sending, tells the buyer, and lets auto-processing carry on from there.

### 8.9 Server · Seller wallet and withdrawals

Status: Done

- Output: `/api/seller/wallet` (available; pending, each with the date it becomes available; commission; per-sale item total, commission on items, shipping and net); withdrawal requests of $20 or more up to the available balance, moving Pending to Paid out on their own.
- Check: ledger tests; 90% coverage.
- Built: `GET /api/seller/wallet` (balances, this month's sales and commission, paid out this year, the latest 50 sales with items, commission, shipping, net and state, and the payouts); `POST /api/seller/wallet/withdrawals` takes $20 or more out of the available balance at once (so it cannot be asked for twice), and auto-processing marks it Paid out with a `withdrawal_paid` notification. An admin's rejection, which puts the money back, comes with the admin panel. Wallets module at 100% line coverage.

### 8.10 Server · Seller questions, reviews and store profile

Status: Done

- Output: questions and reviews about the store's products with answer and public reply; `/api/seller/store` to edit logo, name (3 to 40), description, contact, city, ships within and main categories (no store link field).
- Check: tests for each.
- Built: `GET /api/seller/questions` (Waiting: about products the store has an offer of and its owner has not answered; Answered, with the store's answer), answered through the existing `POST /api/questions/{id}/answers` (Seller badge, asker told). `GET /api/seller/reviews` (breakdown, happy buyers, reply rate, filters all, needs reply, 4 and 5 stars, 3 and below) and `PUT /api/seller/reviews/{id}/reply` (a public reply, translated on save, shown on product and store reviews). `GET`/`PATCH /api/seller/store`: logo, name, description, email, phone, country, city, ships within 1 to 3 days and 1 to 3 main categories; the GET also gives the side menu's counts. Approving a seller request now copies contact, country and categories to the store. The seed gives Karimi Tech its profile, 3 reviews (2 replied) and 4 questions (2 waiting).

### 8.11 Client · Seller panel layout

Status: Done

- Output: `/seller` layout with the side menu (desktop); the mobile seller screens opened from the Account tab's Seller panel row.
- Check: matches the seller frames' side menu and M-Account's seller row.

### 8.12 Client · Dashboard

Status: Done

- Output: store card, dark sales card with the 30-day chart, four figures, To do and Manage.
- Check: matches A v2 · Seller dashboard, desktop and mobile.
- Changed: the figures say "Sales this month" and "Commission this month" rather than naming the month, because the server counts the Gregorian month and Persian dates use the Solar Hijri calendar (and Kurdish dates are all numbers).

### 8.13 Client · Offers

Status: Done

- Output: Add an offer with catalog search and Sell this; per offer price, buy-box state, stock stepper and visible switch.
- Check: matches A v2 · Offers, desktop and mobile.
- Server additions: each offer has `bestOther` (the cheapest offer on sale from another store, same version and condition) for the buy-box state; catalog search gives each version's seller count and best new price.

### 8.14 Client · My products

Status: Done

- Output: submit a product, the duplicate warning box (grey, not cream), status chips and notes, Fix and resubmit, and "Can't find your category? Request a new one".
- Check: matches A v2 · My products, desktop and mobile.
- Server additions: `GET /api/seller/products/fields` (the category type's fields for the form), `GET /api/seller/products/duplicates` (likely duplicates while typing, closest first) and `POST /api/seller/products/{slug}/resubmit` (a rejected product back to review with new photos). `mergedInto` now carries the target's title. The seed adds Sara's submissions: Aurel Buds Pro (live), a rejected clear case and an Orra 9 copy merged into it.

### 8.15 Client · Packages

Status: Done

- Output: tabs with Start checking and Mark as sent.
- Check: matches A v2 · Packages, desktop and mobile.
- Built: To handle, On the way and Done (the server's tabs, as on mobile) rather than the desktop frame's To handle, Sending, Delivered and Returned chips; the list refreshes every 10 s while auto-processing moves packages, with 20 per page.

### 8.16 Client · Wallet

Status: Done

- Output: balances, withdraw form (minimum $20, All), per-sale earnings with chips, payouts.
- Check: matches A v2 · Seller wallet, desktop and mobile.
- Built: Pending shows each earning's release date once delivered. The payout box says "Your bank account on file" without the last digits, since the wallet API does not give them.

### 8.17 Client · Questions and reviews

Status: Done

- Output: Waiting and Answered questions with an answer box; reviews with breakdown, reply rate, chips and a public reply.
- Check: matches their desktop and mobile frames.
- Built: answers go through the public answer route (Seller badge); replies are public and translated. Report review is left out (an admin tool in phase 9). Text buyers write keeps its own direction, so English questions read right on Persian pages.

### 8.18 Client · Store profile

Status: Done

- Output: the store profile form with a live preview and Save.
- Check: matches A v2 · Store profile, desktop and mobile.
- Built: main categories are the level below the departments, up to 3.
