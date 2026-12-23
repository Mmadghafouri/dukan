# Phase 8: Seller panel

Status: Todo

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

Status: Todo

- Output: `/api/seller/dashboard` (sales, packages to handle, pending and available earnings, commission this month, last 30 days by day), Seller role required.
- Check: tests with Karimi Tech's seed data.

### 8.4 Server · Offers

Status: Todo

- Output: `/api/seller/offers`: search the catalog by name, brand or barcode; add an offer to a variant; edit price, stock, condition, handling time and warranty; pause; used offers with their own photos and note.
- Check: tests for each, and that a seller cannot edit another store's offer.
- Note: every add, edit, pause or delete calls `recordPrices()` (7.15) in its transaction, so the price history follows; a deleted offer is passed before it is deleted.

### 8.5 Server · Price-drop alerts

Status: Todo

- Output: when an offer's price drops, people with that product in a list get a Price drops notification.
- Check: a test with a saved product.

### 8.6 Server · Submit a product

Status: Todo

- Output: `/api/seller/products`: submit a new product (category, title, photos, the type's fields) as pending, with likely duplicates stored; auto-processing moves it to live; status list (pending, live, rejected with reason, merged).
- Check: tests for required fields and auto-approval.

### 8.7 Server · Ask for a new category

Status: Todo

- Output: `/api/requests/category` (name 2 to 40, where it goes, what will be listed); never approved automatically.
- Check: a test that it waits for an admin.

### 8.8 Server · Seller packages

Status: Todo

- Output: `/api/seller/packages` with To handle, On the way and Done; mark Checking and Sending by hand.
- Check: tests for allowed steps only.

### 8.9 Server · Seller wallet and withdrawals

Status: Todo

- Output: `/api/seller/wallet` (available; pending, each with the date it becomes available; commission; per-sale item total, commission on items, shipping and net); withdrawal requests of $20 or more up to the available balance, moving Pending to Paid out on their own.
- Check: ledger tests; 90% coverage.

### 8.10 Server · Seller questions, reviews and store profile

Status: Todo

- Output: questions and reviews about the store's products with answer and public reply; `/api/seller/store` to edit logo, name (3 to 40), description, contact, city, ships within and main categories (no store link field).
- Check: tests for each.

### 8.11 Client · Seller panel layout

Status: Todo

- Output: `/seller` layout with the side menu (desktop); the mobile seller screens opened from the Account tab's Seller panel row.
- Check: matches the seller frames' side menu and M-Account's seller row.

### 8.12 Client · Dashboard

Status: Todo

- Output: store card, dark sales card with the 30-day chart, four figures, To do and Manage.
- Check: matches A v2 · Seller dashboard, desktop and mobile.

### 8.13 Client · Offers

Status: Todo

- Output: Add an offer with catalog search and Sell this; per offer price, buy-box state, stock stepper and visible switch.
- Check: matches A v2 · Offers, desktop and mobile.

### 8.14 Client · My products

Status: Todo

- Output: submit a product, the duplicate warning box (grey, not cream), status chips and notes, Fix and resubmit, and "Can't find your category? Request a new one".
- Check: matches A v2 · My products, desktop and mobile.

### 8.15 Client · Packages

Status: Todo

- Output: tabs with Start checking and Mark as sent.
- Check: matches A v2 · Packages, desktop and mobile.

### 8.16 Client · Wallet

Status: Todo

- Output: balances, withdraw form (minimum $20, All), per-sale earnings with chips, payouts.
- Check: matches A v2 · Seller wallet, desktop and mobile.

### 8.17 Client · Questions and reviews

Status: Todo

- Output: Waiting and Answered questions with an answer box; reviews with breakdown, reply rate, chips and a public reply.
- Check: matches their desktop and mobile frames.

### 8.18 Client · Store profile

Status: Todo

- Output: the store profile form with a live preview and Save.
- Check: matches A v2 · Store profile, desktop and mobile.
