# Store App: Product Requirements Document

Dec 14, 2026 · @beho · Status: Draft v1

## Overview

Store App is a multi-vendor, multi-language marketplace modelled on Digikala's logic (one catalog, many sellers per product), with its own modern, international design. It is a portfolio project: every external process (payment settlement, shipping, approvals) is simulated, but every flow is complete and testable end to end by a recruiter in a few minutes.

**Goals**

- Show production-grade full-stack work: typed client and server, CI checks, real-time updates, auth with OAuth, i18n with RTL.
- Model a real marketplace: shared catalog, seller offers (new and used), commission, wallets, multi-seller orders.
- Run at $0 in production (Vercel, MongoDB Atlas free tier, Pusher, Upstash QStash, Stripe test mode).
- Let a visitor experience every role (buyer, seller, admin) without waiting on a human.

**Non-goals**

- Real money movement, real shipping or real tax handling.
- Native mobile apps (the web app is fully responsive instead).
- Shared code packages between client and server: they talk only over the REST API.

**Simulation principle**

Anything that would normally wait on a person or a provider is driven by the auto-processing engine (see Requests and auto-processing). When it is on, statuses advance every X seconds and users are told so in the UI. When it is off, admins advance everything by hand. Admin actions always work, whatever the setting.

## Roles and permissions

Four roles exist; a person holds one base role (User) and may gain Seller and Super-admin on top, and can hold all of them at once. One account owns at most one store, and each store has one owner. Super-admin is the only admin role.

| Capability | Guest | User | Seller | Super-admin |
| --- | --- | --- | --- | --- |
| Browse, search, filter, read reviews and Q&A | Yes | Yes | Yes | Yes |
| Cart (guest cart merges on sign-in) | Yes | Yes | Yes | Yes |
| Checkout, wallet, favorites, addresses, notifications |  | Yes | Yes | Yes |
| Review (verified buyers), ask and answer questions |  | Yes | Yes | Yes |
| Request Seller or Admin role |  | Yes | Yes | Seller |
| Seller panel: offers, own products, packages, wallet, withdrawals |  |  | Yes | Yes |
| Create, edit, delete catalog products, categories, brands, attributes |  |  |  | Yes |
| Approve or merge seller-submitted products |  |  |  | Yes |
| Orders, users, sellers, requests, withdrawals, discount codes, finance, settings |  |  |  | Yes |
| Approve admin requests (approval makes a Super-admin) |  |  |  | Yes |

**Rules**

- The seeded Super-admin (the Owner admin) and the seeded demo accounts cannot be blocked, edited, demoted or deleted by any other Super-admin. Otherwise Super-admins can manage each other.
- Become-admin requests follow the auto-processing setting, like become-seller requests; approval makes the requester a Super-admin with every admin power.
- Become-seller requests follow the auto-processing setting.
- Seed data (demo catalog, demo accounts) is flagged `isSeed` and protected from deletion by non-super-admins.
- Platform-owned stock is sold by a built-in seller account, "Store App", so all offers share one model.

## Catalog model

Each real-world product exists once in the catalog; sellers attach offers to it instead of creating copies.

| Entity | Purpose | Key fields |
| --- | --- | --- |
| Category | Tree of departments (e.g. Electronics > Phones) | name (per language), slug, parent, icon, image, productType |
| Product type | Attribute schema shared by categories | name, attribute groups, which attributes are filterable, which are variant axes |
| Attribute | One field of a product type | key, label (per language), kind (text, number + unit, boolean, enum, multi-enum, color), required, filterable |
| Brand | Manufacturer | name, slug, logo, categories |
| Product | The canonical item | title, description, images, brand, category, attribute values, variants, status (draft, pending, live, rejected, merged), createdBy |
| Variant | Buyable combination of variant axes | product, axis values (e.g. color = Black, storage = 256 GB), SKU |
| Offer | A seller's listing of a variant | seller, variant, condition, price, compare-at price, stock, handling time, warranty text |

**Product types.** A product type is the list of fields a product has. Each field has a name, a kind (Text, Number with a unit, or Choice with its list of choices) and three switches: Required (a seller must fill it), Filter (it appears as a filter on the product list of every category using the type) and Translated (its value is translated on save; numbers and units never are). Every category picks one type; the seller form, the product page’s spec table and the filters are built from it. Removing a field hides it on products that already have it; nothing is deleted. The demo has four types: Phone (10 fields), Laptop (8), Audio (6) and General (5, used by 14 categories).

**Dynamic product pages**

- The product type defines which attributes appear, grouped into a spec table (e.g. Display, Battery, Camera for phones; Material, Size for clothing).
- Filterable attributes become filters on the category listing automatically.
- Variant axes become selectors on the product page (color swatches, size chips).

**New and used**

- Condition is set per offer: New, or Used with a grade (Like new, Good, Fair).
- A Used offer carries its own photos and a condition note; the product page shows them in place of the catalog gallery when that offer is selected.
- The product page has a New / Used toggle; each side lists its sellers sorted by price, with the best offer pre-selected (the "buy box").

**Avoiding duplicates**

1. A seller adding stock first searches the catalog by name, brand or barcode and attaches an offer to an existing product.
2. Only if nothing matches can they submit a new product, which enters `pending`.
3. On review, the admin sees likely duplicates (same brand, similar title) and can approve, reject with a reason, or merge into an existing product. Merging moves the seller's offer onto the existing product.
4. Pending products follow the auto-processing setting; auto-approval skips the duplicate check, so seed data should cover common items.

**Content language**

Sellers and admins write content in one language: the one their panel is open in. The server translates title, description and text attributes into the other three languages and stores them per language. Editors can review and override any translation. Missing translations fall back to English.

## Marketplace money

The platform keeps 5% of every third-party sale and 100% of its own sales; every balance change is an entry in a ledger, so wallets can always be rebuilt from history.

**Currency and amounts**

- All prices are in US dollars, stored as integer cents.
- Commission is a platform setting (default 5%) taken from item prices only, never from shipping, snapshotted onto each package at checkout so later changes don't rewrite history.

**Wallets**

| Wallet | Money in | Money out | Who sees it |
| --- | --- | --- | --- |
| User wallet | Deposits via Stripe test checkout; refunds from cancellations and returns | Paying for orders | The user |
| Seller wallet | Item total minus commission, plus the full shipping fee; pending until the return window closes | Withdrawal requests | The seller (with a per-sale commission breakdown) |
| Platform revenue | Commission on seller packages; 100% of Store App packages | Discount-code costs; refunds on its own packages | Super-admin only |

- Users can only deposit; they cannot withdraw. Minimum deposit $5, maximum $10,000 per deposit.
- Seller earnings are held as "pending" until the 7-day return window after delivery closes (real days, also in demo mode), then move to "available". A return reverses the pending earning, so a seller wallet never goes below zero.
- Withdrawals are simulated payouts. They follow the auto-processing setting and can be approved or rejected by the Super-admin.

**Ledger**

Every movement writes one immutable entry: wallet, type (deposit, order payment, seller earning, commission, refund, withdrawal, discount cost, adjustment), amount, balance after, and a reference to the order, package or request. Balances are updated in the same MongoDB transaction as the entry.

**Discount codes**

- Created by the Super-admin. The platform pays the discount; sellers always receive their full price minus commission.
- Type: percent or fixed amount, with an optional maximum discount for percent codes.
- Scope: whole cart, a category, a product or a seller.
- Limits: minimum order total, start and end date, total uses, uses per user, first order only.
- One code per order. The discount is split across eligible packages in proportion to their totals. A cancel or return refunds what the buyer paid for that package (its discount share is not refunded).

**Shipping**

Each seller package has a flat shipping fee (default $4.99), free when that package’s item total before any discount is $50 or more. The fee goes to the seller in full. Both values are platform settings.

## Shopping flows

A buyer goes from search to a tracked, split order in one checkout; each step below names the behavior the UI must support.

**Search (header, every page)**

- One box searches products, categories, brands and sellers, grouped in a dropdown as you type (debounced 250 ms).
- Shows recent searches (per user, last 10) and popular searches when empty.
- Enter opens the results page with the query in the URL. Matches in any language return the product. Search runs on Atlas Search, which allows typos and powers Did you mean.

**Listing and filters**

- Filters: category tree, brand, price range (slider + inputs), condition (New, Used grade), color, seller, rating, in stock only, has discount, plus every filterable attribute of the category's product type.
- Sort: relevance, newest, best selling, most viewed, price low to high, price high to low, top rated.
- All filter, sort and page state lives in the URL (nuqs) so results are shareable and back-button safe.
- Applied filters show as removable chips with a "Clear all".

**Product page**

- Gallery with zoom; title, brand, rating summary, variant selectors, New / Used toggle.
- Buy box: best offer (lowest price in stock; ties go to the higher seller rating, then the shorter handling time), seller name and rating, condition, stock, handling time, add to cart, add to list.
- "Other sellers" list for the selected variant and condition, each with price and add to cart.
- Sections: description, spec table (from the product type), reviews, questions, similar products, recently viewed.

**Cart**

- Grouped by seller (one future package each), with per-package shipping and subtotal.
- Quantity changes are capped by offer stock; price or stock changes since adding are flagged.
- Guest carts are kept in local storage and merged into the account cart on sign-in.
- "Save for later" moves an item out of the cart.
- The header’s cart icon opens a mini-cart: items with remove, the subtotal, an Edit cart link and one main button, Proceed to checkout (to the Address step).

**Checkout (4 steps: Cart, then the three below)**

1. Address: pick a saved address, or add one in a modal with a map picker (the same modal as the Addresses page).
2. Review: packages and shipping per package.
3. Payment: discount code (one per order), then wallet, Stripe test card, or wallet first with the rest by card.

Stock is reserved for 15 minutes once payment starts and released if it fails or expires. Checkout needs an account: a guest who proceeds signs in and returns to Address with the cart merged. An account without a verified email (Telegram only) adds and verifies one on the Address step. Card payments and wallet deposits use Stripe’s Payment Element inside the page; a card that needs 3D Secure gets Stripe’s own pop-up, with no bank-check screen of ours.

**Orders and packages**

An order holds one package per seller. Each package moves through: Paid → Checking → Sending → Delivered, with Cancelled and Returned as side exits. The order's status shown to the user is derived from its packages (e.g. "Partly delivered").

**Cancel and return**

- Cancel: allowed while a package is Paid or Checking. Refund to wallet at once; stock restored.
- Return: allowed within 7 days of delivery with a reason and optional photos. The return request follows the auto-processing setting; on approval the refund goes to the wallet and the seller's earning and commission are reversed.

## Engagement features

Reviews and questions are two separate sections on the product page; both support likes and dislikes, and every user-facing event can raise a notification.

**Reviews**

- Only verified buyers can review, once per delivered order line, from the product page or the order.
- Content: 1 to 5 stars, title, text, pros and cons lists, up to 5 photos, optional "recommend" yes/no.
- Shows a "Verified buyer" badge, the variant bought, the seller, and New or Used.
- Summary: average, count, star distribution bars, and the share who recommend.
- Sort by newest, most helpful, highest or lowest rating; filter by stars and with photos.
- Like and dislike per review (one vote per user, changeable). Users can report a review; Super-admin can hide it.

**Questions and answers**

- Any signed-in user can ask a question about a product.
- Users, the product's sellers and admins can answer; answers show a Seller or Store badge.
- Each question is a thread: answers can be replied to one level deep.
- Like and dislike on questions and answers. Sort answers by most helpful.
- The asker is notified of new answers; sellers of the product are notified of new questions.

**Favorite lists**

- A default "Favorites" list plus any number of named lists (e.g. "Gift ideas").
- "Add to list" opens a picker with checkboxes and "New list".
- Lists show price and stock changes since an item was added. Lists can be renamed, deleted and shared by private link.

**Latest visits**

- Each product page view by a signed-in user is stored (guests: local storage).
- Kept for 30 days through a MongoDB TTL index, capped at the 50 most recent per user, de-duplicated per product.
- Shown in the user panel and as a "Recently viewed" strip on home and product pages. Users can clear one or all.

**Notification center**

- Bell in the header with an unread count and a dropdown of the 5 latest (All and Unread chips, Mark all as read, See all notifications at the bottom); a full page in the user panel.
- Delivered in real time through Pusher private channels; mark one or all as read.
- Categories, each switchable per user: Orders, Payments and wallet, Requests and roles, Reviews and questions, Price drops on list items, Promotions, Security (always on).
- Email copies via Gmail SMTP for Security, Orders and Requests, also switchable per category.

## Requests and auto-processing

One Super-admin setting decides whether waiting steps advance on their own every X seconds (default on, 10 s); manual admin actions work either way, and users see live updates through Pusher.

**What it covers**

| Item | Steps advanced automatically | Auto-processed? |
| --- | --- | --- |
| Order package | Paid → Checking → Sending → Delivered | Yes |
| Become-seller request | Pending → Approved | Yes |
| Seller-submitted product | Pending → Live | Yes |
| Seller withdrawal | Pending → Paid out | Yes |
| Return request | Pending → Approved → Refunded | Yes |
| Become-admin request | Pending → Approved | Yes |
| New-category request (from a seller) | Pending → Added or Rejected | Never: an admin adds it, with names in all four languages |

**Settings (admin panel)**

- Auto-processing on or off (one switch for all items above).
- Interval X in seconds, 5 to 3,600, default 10.
- Turning it off stops new automatic steps at once; anything already scheduled re-checks the setting when it fires and does nothing if it is off.

**How it runs at $0 on Vercel**

Vercel functions cannot keep a 10-second timer, so each step schedules the next one through Upstash QStash.

1. When an item enters an auto-processable state, the server publishes a QStash message with a delay of X seconds pointing at `POST /internal/jobs/advance`.
2. QStash calls that endpoint after the delay; the server verifies the QStash signature.
3. The handler re-reads the setting and the item. If auto is on and the item is still in the expected state, it moves it one step and writes a history entry.
4. The server sends a Pusher event to the owner's private channel and creates a notification.
5. If there is a next step, it schedules another message. Messages carry an idempotency key (item id + target state), so retries never double-apply.
6. Turning auto back on re-schedules every waiting item once.

Budget check: QStash's free tier is 1,000 messages a day (a soft limit, confirmed on 23 Dec), which is about 250 four-step orders a day. If the demo gets busier, the fallback is a client tick: an open page pings the server, which advances any overdue items.

**What users see**

- A note on every waiting item: "Updates automatically every 10 s (demo mode)" while auto is on, or "Waiting for an admin" while off.
- A live status timeline that moves without a refresh, plus a toast and a notification on each change.

**Request page (user panel)**

- Become a seller: store name, logo, short description, contact email and phone, country and city, main categories. One open request at a time; a rejected request shows the reason and can be resubmitted.
- Become an admin: open to buyers and sellers. A short reason (20 to 300 characters) and a Send button; approved by auto-processing like a seller request, or by a Super-admin while auto-processing is off; approval gives every admin power. A Become an admin link sits in the side menu of both the user and the seller panel, and the account overview has an Admin access tile. Sellers have no store link field; the storefront address is made from the store name.

## Pages

The app has 4 public storefront pages, 3 role panels and the auth pages; every panel page below maps to a feature in this document.

**Storefront**

| Page | Route | Contents |
| --- | --- | --- |
| Home | `/` | Hero carousel, category shortcuts, flash deals with countdown, promo banner grid, best sellers, brand strip, category rails, used-item deals, recently viewed |
| Product list | `/search`, `/c/[category]`, `/b/[brand]`, `/s/[seller]` | Filters sidebar (drawer on mobile), sort bar, result grid, pagination |
| Product detail | `/p/[slug]` | Gallery, variants, New / Used, buy box, other sellers, specs, reviews, Q&A, similar |
| Cart and checkout | `/cart`, `/checkout/*`, `/checkout/result` | Cart by seller, address, review, payment, success or failure |
| Seller storefront | `/s/[seller]` | Store header, rating, products |
| Static | `/about` | What storeapp is and how it works |

**User panel** (`/account`)

- Overview: recent orders, wallet balance, open requests, unread notifications.
- Orders: list with status filter; order detail with per-package timeline, cancel, return, invoice.
- Wallet: balance, deposit (Stripe), transaction history.
- Favorite lists; Latest visits; My reviews; My questions.
- Addresses (map picker); Notifications and notification settings.
- Requests: become seller, become admin, with live status.
- Profile and security: name, avatar, email, password, linked Google and Telegram, active sessions.

**Seller panel** (`/seller`)

- Dashboard: sales, orders to handle, earnings pending and available, commission paid this month, chart of last 30 days.
- Offers: add an offer to an existing product (search the catalog), edit price, stock and condition, pause.
- My products: submit a new product, request a new category when none fits, track pending, rejected or merged status.
- Packages: incoming packages and their status; seller can mark Checking and Sending by hand.
- Wallet: balance, per-sale breakdown (price, commission 5%, net), withdrawals.
- Questions about my products; Reviews of my products; Store profile.

**Admin panel** (`/admin`)

- Dashboard: revenue, commission earned, orders by status, new users and sellers, charts.
- Catalog: all products (search, edit, hide), pending products (with duplicate suggestions and merge), categories and brands, product types and their fields; one row of section links joins the four.
- Orders: a list of all orders with search and status filters, and an order page with its packages and manual actions for every status step, cancel, refund.
- Users and sellers: list, detail, password reset link, block and unblock with a reason; admin access comes only from an approved admin request.
- Requests: seller, admin, new category, returns, withdrawals, with approve and reject; new category requests always wait for a person; admin requests wait only while auto-processing is off.
- Finance: platform ledger, commission report, discount-code cost.
- Discount codes; Reviews and questions moderation; Home page content (banners, rails).
- Settings: auto-processing on or off and interval, commission rate, shipping fee and threshold.

There is one admin role, Super-admin, and it sees every section.

## Authentication

Users sign in four ways (password, emailed 6-digit code, Google, Telegram) and stay signed in through httpOnly cookies issued by the Express server.

**Methods**

- Email and password: sign up with name, email, password (min 8 chars, checked against common passwords); email must be verified with a 6-digit code before checkout.
- Email code login: enter an email, receive a 6-digit code, enter it. Codes expire after 10 minutes, allow 5 attempts, and a new one can be sent after 60 s.
- Google OAuth (authorization code flow on the server).
- Telegram Login Widget, verified on the server with the bot token hash.
- Forgot password: emailed 6-digit code, then set a new password; all other sessions are signed out.
- Accounts with the same verified email are linked; users can link or unlink Google and Telegram in Profile (at least one method must remain).

**Sessions**

- Short-lived access token (15 min) and a rotating refresh token (30 days), both httpOnly, Secure, SameSite=Lax cookies.
- The Next.js app proxies `/api/*` to the Express server through rewrites, so cookies are first-party on the client's domain. This avoids cross-site cookie problems between two Vercel domains.
- Refresh tokens are stored hashed with device info; users can see and revoke sessions. Reuse of an old refresh token revokes the whole family.
- Rate limits on sign-in, code sending and password reset per IP and per email.

**Demo accounts**

There is no demo guide page: visitors explore the site on their own and sign up like any shopper. A new account starts empty (no wallet money, orders or store); card fields show the Stripe test card 4242 4242 4242 4242. Every night at 03:00 UTC the demo resets: seeded stock, prices and demo accounts return to their seed state, and visitor accounts unused for 7 days are deleted with everything they own. Packages keep a copy of the store name, items and prices from checkout, so other buyers’ orders stay whole. Seeded accounts (buyer, seller) hold the sample data. The Owner admin’s credentials are private to you; any visitor can become a Super-admin through a Become an admin request.

## Languages and RTL

The UI ships in 4 locales, English by default; 3 of them are right-to-left and use Yekan Bakh.

| Locale | Code | Direction | Font | Digits |
| --- | --- | --- | --- | --- |
| English (default) | `en` | LTR | Display + body sans (see Design) | Latin |
| Persian | `fa` | RTL | Yekan Bakh | Persian |
| Arabic | `ar` | RTL | Yekan Bakh | Arabic-Indic |
| Kurdish, Sorani (Iraqi Kurdistan) | `ckb` | RTL | Yekan Bakh | Arabic-Indic |

- Locale is a URL prefix (`/fa/p/...`), English has none; chosen locale is remembered in a cookie and in the user's profile.
- A language menu in the header (desktop) and on the Account tab (mobile, as a bottom sheet) lists English, فارسی, العربية and کوردی by their own names; prices stay in US dollars.
- next-intl provides messages, plurals, and number, currency and date formatting. Prices always show in USD, formatted for the locale.
- UI strings are short and keep the same meaning in every language; no long marketing copy in translated UI.
- Layout uses logical CSS properties only (`ms-`, `pe-`, `start`, `end`) so components flip without extra code; directional icons (arrows, chevrons, carousels) mirror in RTL.
- Emails are sent in the recipient's language.
- Product content is translated server-side on save (see Catalog model) and served in the request's locale with English fallback.

## Design system

The look is a confident red-accented marketplace: Digikala's density and logic, with the calmer spacing and type of global stores like Apple Store, Zalando and Amazon's newer pages. shadcn/ui is only the accessible base; nothing should look like stock shadcn.

**What we take from the references**

- Digikala: red brand accent, category shortcut row, a red "flash deals" band with a countdown and a horizontal product rail, 4-up promo banner grid.
- Technolife: full-bleed hero with one bold headline and one button; framed product rails.
- Milli: a deep, dark hero with a floating card overlapping the next section; stats band with large numbers.
- Global stores: generous white space, large product imagery, clean spec tables, sticky buy box.

**Tokens (final, A v2)**

| Token | Value | Use |
| --- | --- | --- |
| Brand red | #E5243B | Main buttons, discounts, deal bands, active and selected states |
| Brand red, deep | #B4142A | Text on red tints, pressed and hovered red |
| Ink | #0F1115 | Text, dark stat cards, active filter chips, logo tile |
| Page | #F6F7F9 | Page background |
| Surface | #FFFFFF | Cards, panels, inputs |
| Lines | #ECEDF0 cards · #E1E3E8 controls · #F1F2F4 row dividers | Borders and dividers |
| Secondary text | #374151 body · #4B5563 supporting · #6B7280 labels | Everything that is not a title or value |
| Peach | #FFE6D5 | Used-deals promo, warm tiles |
| Amber | #FFB800 stars · #FFF8E6 tint · #8A5A00 text | Ratings, used grades, demo-mode notes |
| Navy | #0B1533 · #EEF1F8 tint | Avatars, hero and promo backgrounds, info badges |
| Status pills | Grey #F3F4F6 / #374151: Paid, Paused, Not sent, Ended · Amber #FFF8E6 / #8A5A00: Checking, Pending, Waiting for you, In progress · Navy #EEF1F8 / #0B1533: Sending, Scheduled, Merged · Green #ECFDF3 / #067647: Delivered, Live, Approved, Active, Available, Paid out · Red #FEF3F2 / #B42318: Cancelled, Refunded, Returned, Rejected, Reversed, Out of stock, Blocked | Order, package, request and offer states, always with a word |
| Success | #067647 text · #ECFDF3 tint · #ABEFC6 border | Saved and sent notes, positive amounts, done markers |
| Error | #B42318 text · #FEF3F2 tint · #F8C9CF border · #FFF5F6 confirm box | Form errors, destructive confirmations (cancel, reject, block, reset), negative amounts |
| Live dot | #12B76A | Auto-processing on, online and unread dots (unread notifications use brand red) |

- Radius: 14 to 20 px cards, 10 to 12 px inputs and buttons, full pills for chips, badges and status. Mobile: cards 24 px, hero and sales cards 24 to 28 px, sheets 28 px on top, buttons 14 to 16 px, fields 14 px, icon buttons and switch tracks fully round; a nested corner is the outer radius minus the padding.
- Type: Plus Jakarta Sans 400 to 800. Page titles 30 px / 800, section titles 18 to 20 px / 800, body 13 to 14 px, labels 12 to 13 px; tabular figures for prices. RTL: Vazirmatn until the Yekan Bakh files arrive, with Persian digits in Persian and Arabic-Indic digits in Arabic and Kurdish. Mobile: page titles 22 px / 800 (30 px on the Categories tab), section titles 16 px / 800, body 13.5 to 15 px, labels 12 to 12.5 px; fields use 15 to 16 px text so phones do not zoom.
- Layout: content up to 1280 px wide with 32 px side padding; 24 px between columns, 14 to 20 px between cards.
- Elevation: borders and tints, no shadow on cards; one soft shadow (0 8px 24px rgba(15,17,21,.08)) only for floating layers such as menus, tooltips, price tags on pictures, the mobile dock and sticky bars.
- Icons: drawn line icons on a 24 px grid with a 1.8 px stroke; never emoji or text characters.
- Motion: 150 to 250 ms ease-out; skeleton loaders for all async content; respects reduced motion. Full rules under Motion in production, below.
- Accessibility: text contrast of at least 4.5:1, touch targets of at least 44 px, real buttons, links and labelled fields, and a visible keyboard focus ring.

**Theme**

Light mode only. Dark mode is out of scope for this version, so there is no theme toggle in the header.

**Component direction**

- Product card ("Clean float"): white card with 12 px padding; a 4:5 picture with an 18 px radius on the page grey #F6F7F9, the same background for every product, that lifts 4 px on hover; a white discount badge with red text; a heart; brand in small caps with the rating; a two-line name; the price with the old price crossed out and the seller count; "Used from $X" on used items. No + button.
- Header: demo bar, logo, wide search, language, notifications, then Sign in when signed out or an account pill (avatar, first name, wallet balance) when signed in, and the cart with its count. A second row holds All categories, the category links, Used deals in red, and the delivery address chip.
- Panels (account, seller, admin): a side menu of three cards (identity, navigation with counts and red badges, secondary links); the active item has a grey fill and a 3 px ink bar. Content uses plain data tables (grey header row, bold row headers), filter chips (ink when active, with counts), status pills, inline confirmation boxes instead of pop-ups (adding an address is the one modal), and empty states with an icon, one line and an action.
- Feedback: demo-mode notes in an amber box, form errors in a red-tint box above the button, success as green text beside it. Toasts use Sonner from shadcn/ui, restyled: 14 px radius, a title, an optional detail line and at most one action; each type has its own colour, shared by the toast, its border, the icon tile and the action button (success green, info navy, warning amber, error red); bottom centre, above the tab bar on mobile, 4 s, errors stay until dismissed. Keyboard focus ring everywhere: a 2 px white gap, then 2 px ink #0F1115, following the element's radius, on :focus-visible only. Skeletons in the shape of the content with a 1.4 s shimmer (off with reduced motion), no spinners. Empty states: icon on a grey tile, one bold line, one short line, one action (red to start something, white to clear a filter).
- Mobile (web app, 390 × 844 screens): no borders on surfaces, white cards and buttons sit straight on the page grey, borders only on text fields, unticked checkboxes and radios, and white chips on a white sheet. Nested corners follow outer radius minus padding (card 20 with picture 14, dock 27 with tab pill 20, segmented control 14 with segment 10, switch 15 with knob 12). Controls are 44 or 52 px tall, icon buttons are 44 px circles, icons sit centred in fixed boxes, titles centre on a three-column grid. A floating tab dock (66 px, 16 px from the edges, soft shadow) with four equal tabs, Home, Categories, Cart, Account, each an icon over an 11 px label; the active tab is an ink pill. Filter and sort open as bottom sheets (28 px top radius, grab handle, dimmed background, close button on a grey circle). Horizontal rails run edge to edge and snap, with scroll padding so the first item lines up with the 20 px page margin. Sticky add-to-cart bar on the product page. Every inner page shares one sticky header: Back, a search pill that opens Search, then two 44 px icons (bell and heart; share and heart on the product page); tab roots (Categories, Account) show the logo instead of Back, and the page title and count sit on the line below. Checkout keeps the desktop's four steps with a numbered stepper (done steps red with a check and a link back, the current step red with its number, the rest grey) and a sticky bar with the total and Continue, or Pay on the last step. Add to cart flies a small copy of the product into the dock's Cart icon, pops the badge, then opens an "Added to your cart" sheet. The dock, search pill, bell and heart always open mobile screens. A sticky bottom bar (total and Continue, Save, Publish) sits 98 px from the bottom above the dock, or 16 px from it on screens without the dock. Pages that are not a tab (for example Page not found) show the dock with no active tab. The Categories tab layout is described in the Design log.

### Components for code

Every screen on the canvas is built from these pieces. Build them once, in this order, then compose pages from them.

- **Buttons:** primary red (one per view), ink (strong secondary and mobile toolbars), soft grey, white with a line. Heights 44, 46, 48 and 52 px. Press scales to 0.97. Buttons stay enabled: on press they check the form and show what is missing.
- **Fields:** label above, 46 px on desktop and 52 px on mobile, 1 px #E1E3E8 line that turns red when invalid (aria-invalid), a 12 px grey hint below, a live counter for limited text (for example 81 of 160). Problems are gathered in one red box above the main action, one line per missing item.
- **Selection:** filter chips (ink when on, with a count; a swipe row on mobile), segmented control (grey track, white thumb), switch (52 × 32 px track, 24 px knob, ink when on), checkbox and radio with the red accent, tabs (ink pill on mobile, 2 px red underline on desktop page tabs), and the stock stepper (minus, value, plus, 44 px).
- **Numbers and charts:** KPI tiles (label, large tabular number, one supporting line), the dark sales card with a 30-day bar chart (best day white, today red), progress bars (package steps, usage that turns amber at 70% and red at 90%, code usage), and the rating summary with five bars.
- **Lists and rows:** status pills (always with a word), ledger and table rows that stack into label and value on mobile, Manage and To do rows with an icon tile (red tint when something needs action), cards that expand to show details (users), and the side menu on desktop panels.
- **Product pieces:** Clean float product card, compact recently-viewed card, brand wordmark tile, bento tile, round quick-pick bubble, price tags on a picture.
- **Progress through a task:** the four-step checkout stepper, long forms in parts with a done marker each (desktop) or as steps with a red bar and a Continue bar (mobile), and the four-segment package timeline.
- **Confirm and undo:** destructive actions open an inline confirmation in the card (pale red box, the action and Keep it); once done, the card shows what happened with Undo. The one modal is adding an address on desktop; mobile uses bottom sheets.
- **Empty and dead ends:** the empty state (icon tile, bold line, short line, one action), Page not found (search, ways back, categories, popular products) and No results (the query kept, did you mean, filters to remove, tips, closest matches).
- **Mobile chrome:** the shared sticky header, tab roots with the logo, the floating dock, bottom sheets and sticky bottom bars.

### Owner rules learned in design

These came from the owner's feedback. Do not bring them back.

- No grid and list view toggle on product lists.
- Seller storefront: no Follow button and no cover banner; a plain white store card.
- No store link (slug) field anywhere, for sellers or in the seller request.
- Mobile checkout keeps the four steps; never one long page.
- No View cart button on the product page: Add to cart flies to the dock's Cart and opens the Added sheet.
- The About page ends after the stack.
- Columns and side-by-side boxes end at about the same height; no empty space under a short box.
- Mobile should feel like a classy native app: editorial titles, dark hero cards, bento grids, round picks, wordmarks.
- Icons are drawn; never type ★, ✓, → or × as icons.
- Light mode only.
- No Demo guide page: visitors explore the site on their own.
- Tables use the main table style (grey header row, white rows, thin dividers); no cream or tinted cells. Mark a difference with a grey tag or bold text.
- No payment bank-check screen: Pay goes straight to the result page.
- One admin role only: Super-admin. No Product admin or other limited admin roles.
- Status labels keep their status colours, decided on 16 Dec: Checking, Pending, Paused, In progress and Return requested stay amber (#FFF8E6 fill, #8A5A00 text). Amber and cream are used only for these labels; tables, boxes, row tints and info panels never use them.

### Right-to-left details

- Set dir="rtl" and lang on the html element; mirror with logical properties (margin-inline, inset-inline, text-align start) rather than separate RTL styles.
- Chevrons, arrows and progress direction flip; product pictures, price tags, logos and charts do not.
- A price or number next to words is wrapped in bdi with dir="ltr" so the currency sign stays on its side.
- Hide text for screen readers with the 1 px clip method, never a -9999 px offset: the offset made the Persian page scroll sideways to 11,424 px.
- The storeapp wordmark, payment brand chips and app-store badges stay left-to-right.

**Motion in production**

Every change animates; nothing jumps or pops in. The design canvas shows states only, so motion is built in code with Motion for React plus CSS transitions. Under reduced motion everything becomes a short fade or an instant change.

- Timing: 150 ms for small state changes (hover, press, toggles, chips), 200 to 250 ms for menus, sheets and modals, at most 300 ms for page changes. Ease-out to enter, ease-in to leave, springs without bounce for drag and bottom sheets.
- Numbers: prices, totals, discounts, cart and notification counts, wallet balances, ratings, vote counts and dashboard figures roll to their new value, in tabular figures so nothing shifts; count badges pop once when they change.
- Lists and grids: added items fade and slide in, removed ones fade out while their space closes; sorting, filtering and reordering animate each item to its new place; nothing reflows in one jump.
- Buttons and toggles: press scales to 0.97; the heart fills with a short pop when saved; like and dislike (helpful votes) fill and their count rolls; Add to cart turns into a check for about a second while the cart badge pops; switches, radios, checkboxes and segmented controls slide or fill.
- Page movement: route changes cross-fade with a small rise; the product picture morphs from the card to the product page where the browser supports view transitions; active tab pills and underlines slide between tabs; the checkout stepper fills between steps.
- Overlays: modals dim the page and scale in from 0.98; bottom sheets slide up and follow the finger; dropdowns, popovers and toasts slide a few pixels and fade; accordions and inline boxes (confirmations, forms) open and close their height.
- Loading: skeletons cross-fade into the real content with no layout shift.

**No sideways page scroll**

No page may scroll sideways at any width from 320 to 1440 px, in every language, left-to-right and right-to-left. Only the intended swipe rows scroll sideways: mobile flash deals, applied-filter chips, product photos, storage chips, review filters, similar products and recently viewed. Each sits in its own row with snap points and a hidden scrollbar, and shows part of the next item so people can tell it swipes.

- Layout: flex and grid children get min-width 0, long words and URLs wrap, and images and media never exceed their box. Fixed pixel widths are allowed only inside a container with a max width.
- Under 768 px: desktop data tables become stacked rows (label and value per line), the footer columns stack, and toolbars and filter chips wrap to new lines instead of overflowing.
- Overlays: menus, popovers, toasts, sheets and modals stay inside the viewport and flip side near the edge.
- Right-to-left: the same checks run with Vazirmatn and dir="rtl", since translated text is often longer.
- No hiding: overflow-x hidden on the page is not a fix. The cause is found and fixed.
- Tests: a Playwright check opens every route at 320, 375, 390, 768, 1024, 1280 and 1440 px, in English and Persian, and fails if the page's scroll width is larger than its width. It runs in CI on every pull request.

The design frames already pass at their own sizes (390 for mobile, 1280 and 1440 for desktop). Desktop frames squeezed to phone width overflow slightly, so the under-768 rules above must be built, not copied from the desktop frames.

**Design deliverable and handoff to code**

Done on 16 Dec. Every page in the Pages section exists on the canvas for desktop (1440 px frames, 1280 px content) and mobile (390 × 844 px): the storefront and checkout, sign in, the user, seller and admin panels, the seller storefront, Become a seller, About, Page not found and No results, plus a full Persian right-to-left Home, the Home states and the UI kit. Light mode only.

- **Build from tokens and components, not from frame markup.** The frames are the reference for layout, wording, states and demo data; their HTML is a prototype.
- **Each frame's script is the behavior spec.** It shows the validation messages, limits and what every button does (for example a $20 minimum payout, a 3 to 40 character store name, commission between 0% and 30%). Use it as the acceptance check for that screen.
- **Widths between the frames** (391 to 1279 px) follow the No sideways page scroll rules. There are no tablet frames: tablets reuse the mobile components with wider grids until 1024 px, then the desktop layout.
- **Motion** is written in Motion in production, not drawn.
- **First tokens to create** (CSS variables plus the Tailwind theme): color-brand, color-brand-deep, color-ink, color-page, color-surface, color-line-card, color-line-control, color-line-divider, color-text-body, color-text-support, color-text-label, amber, navy, success and error (each with text, tint and border), the status pill pairs, radius-sm/md/lg/xl/sheet, shadow-float, duration-fast (150 ms), duration-base (200 to 250 ms), duration-page (300 ms) and ease-out.
- **Known leftovers to fix while building**, not worth redrawing: the desktop Payment step shows a $250 wallet balance (should be $498.50, of which $250 is used); the desktop Account overview shows the admin request as Pending (the Requests page says Not sent); some older desktop frames type ★, ✓ and → as icons; the desktop Notifications page lists "Your request to become an admin was sent" (the Requests page says Not sent); the cart badge says 2 on most desktop pages but the cart holds 3 items; the seller’s “This may already be in the catalog” box on desktop Submit a product is still cream. The language menu, notifications dropdown and mini-cart are drawn on single frames but belong in the shared header, so every page gets them.
- **Canvas notes:** the Persian Home frame is 1735 px tall and scrolls inside, because a full-height frame would cover the storefront row; the mobile admin row is not linked from the Account tab, because the Super-admin account is private.

## Design decisions and status

Direction A (Crimson Market), version 2, is the chosen design; all designs live on the [Store App UI prototypes](https://claude.ai/artifact/2G78zH7LiDd3LfXzoK7jcb) canvas, page A.

**Canvas map (page A)**

| Group | Frames | Status |
| --- | --- | --- |
| Storefront | A v2 · Home, A v2 · Product list, A v2 · Product page, A v2 · Seller storefront (TechHaus), A v2 · About, A v2 · Page not found, A v2 · No search results | Final |
| Checkout | A v2 · Cart, Address, Review, Payment, Result success, Result failed | Final |
| Sign in | A v2 · Sign in (sign in, create account, email code, reset password in one screen) | Final |
| Home states | Search (empty and typing), Categories mega menu, Notifications panel, Account menu, Sticky header, Loading skeleton, RTL Home (Persian, full page) | Done |
| Mobile | First row: Home, Product list, Sort sheet, Filter sheet, Product page, Product added-to-cart popup, 1 Cart, 2 Address, 2 Address new-address sheet, 3 Review, 4 Payment, Order placed, Payment failed, Seller storefront, About, Page not found, No search results. Second row: Categories, Account, Search, Search typing, Notifications, Sign in, Orders, Order detail, Wallet, Favorite lists, Recently viewed, My reviews, My questions, Addresses, Requests, Profile, Become a seller. Third row: seller panel (8 screens). Fourth row: admin panel (11 screens). 15 and 16 Dec. | Done |
| User panel | Overview, Orders, Order detail, Wallet, Favorite lists, Recently viewed, My reviews, My questions, Addresses, Notifications, Requests, Profile and security, Become a seller (desktop and mobile) | Done |
| Seller panel | Dashboard, Offers, My products, Packages, Wallet, Questions, Reviews, Store profile (desktop and mobile) | Done |
| UI kit | A v2 · UI kit: product-card heart (default, hover, saved, keyboard focus, live), toasts (added, saved, error), keyboard focus ring, skeletons for a product list and a panel, empty states | Done |
| Admin panel | A v2 · Admin dashboard, pending products, order handling, requests, settings, categories and brands, users and sellers, finance, discount codes, moderation, home page content (11 screens, row below the UI kit; mobile versions in a fourth mobile row) | Done |
| Reference | Card prototypes; Archive · B Midnight; Archive · A+B Hybrid | Reference only |

**Home page (A v2), top to bottom**

1. Header: logo, search, language, notifications, account or sign in, cart; category nav with Used deals in red and a delivery address chip. No theme toggle.
2. Hero row: banner on light grey #F1F3F6 with "Same phone. Five sellers. You choose.", a white circle behind the product and hanging price tags (white, white, red lowest). Auto slide show every 4.5 s with clickable dots (phone, headphones, laptop). Beside it: Used box (warm peach #FFE6D5, receipt visual "Same phone, smaller receipt.") and For sellers box (solid red #E5243B, white text).
3. Shop by category: white card, colour-tinted two-tone icon tiles with item counts and small badges.
4. Trust strip: free shipping over $50, 7-day returns, secure payments, live tracking.
5. Flash deals: red band, white cards, 6 per row, white countdown boxes.
6. Used deals: amber band #FFF8E6, 6 per row, grade badges.
7. Best sellers: 5 per row. 8. Fashion: tabs Women, Men, Kids, Shoes, Bags. 9. New arrivals. 10. Category rails: Phones, Laptops, Audio. 11. Recently viewed. 12. Top brands: auto-rotates every 3.5 s, stops when a brand is clicked. 13. Full footer.

Clothing items are mixed into Flash deals and Used deals.

**Product card (all lists)**

"Clean float" style: white card, radius 14, 12 px padding, thin border (no border on coloured bands); tall 4:5 picture with radius 18 on the page grey #F6F7F9 (the same for every product) that lifts 4 px on hover; white discount badge with red text; heart top right; brand in small caps with rating; two-line name; price with old price crossed out and seller count. No + button.

**Style rules**

- Font: Plus Jakarta Sans; RTL uses Vazirmatn until the Yekan Bakh files arrive.
- Brand red #E5243B, ink #0F1115, page #F6F7F9; warm accents: peach #FFE6D5, amber #FFF8E6 and #FFB800, navy #0B1533.
- Light mode only.
- Keep it professional and uncluttered; colour should feel warm, not neutral grey everywhere.

**Pattern for new pages (follow the A v2 design: Home and Product list)**

- Page: background #F6F7F9, content 1280 px wide with 32 px side padding, Plus Jakarta Sans, ink #0F1115.
- Header: the full A v2 header (demo bar, logo, search, language, notifications, Sign in, cart, category menu and delivery address), with the A v2 footer at the bottom of storefront pages.
- Logo: no red. A black (#0F1115) rounded square with a white "s" and a small white dot at the top right corner, followed by the wordmark "store" in ink and "app" in grey #6B7280. Used the same way in the header and the footer.
- Footer: the main page grey #F6F7F9 with a 1 px #E1E3E8 line on top, dark headings #0F1115, links and text #4B5563, white buttons and payment chips with a 1 px #E1E3E8 border.
- Cards: white, 1 px #ECEDF0 border, 14 to 20 px radius, 16 to 24 px padding, no shadow.
- Controls: 10 to 12 px radius; brand red #E5243B for the main button and the selected state.
- Headings: 20 to 24 px, weight 800. Body text 13 to 14 px, labels in grey #6B7280.
- Product lists on a page: "Clean float" cards. Recently viewed: compact strip, as on Home.
- No large empty areas: columns should end at about the same height.

**How to work on the design**

- Make changes on the A v2 frames.
- When the owner says "rewind", restore the previous version exactly.
- Do not move frames the owner placed on the canvas.

**Design log**

Every screen was designed by 16 Dec. This log keeps what was decided at each step; the open leftovers are listed under Design deliverable and handoff to code.

- Consistency pass on the older frames: done on 15 Dec (avatar-pill header on Address, Review, Payment and both Results; grey Paid pills on Result; navy instead of indigo badges; drawn icons for the cart stepper, review pros and cons, deal and page arrows; Sign in, View order and account-menu links). Still open: the ★, ✓ and → characters used inside text.
- UI kit artboard: done on 15 Dec (A v2 · UI kit, below the seller panel). It shows the product-card heart in every state, toasts, the keyboard focus ring, skeletons for a product list and a panel, and empty states.
- Mobile: Home, Product list and its sort and filter bottom sheets done on 15 Dec, with a floating tab dock and nested corners that follow outer radius minus padding. Product page, the four checkout steps and both Results done later on 15 Dec: the product page carries everything the desktop one has (gallery, condition, colour and storage, best offer with condition note, delivery, returns and warranty, other sellers, highlights, description, all 10 specs, price history, reviews with pros, cons, helpful votes and report, questions and answers with Ask, similar phones, recently viewed, and a Save-to-a-list sheet from the heart) a sticky header (back, search, share, save) and the bottom menu. The Product list, its sheets and the Cart use the same sticky header (back, search, notifications, favorite lists) with the page title and count on the line below. Add to cart sends a small copy of the product flying into the menu's Cart icon, the badge pops from 3 to 4, and an "Added to your cart" popup shows the cart total with Go to cart and Continue shopping; there is no View cart button, and the buy bar then shows the quantity stepper, the cart groups packages by seller with a checkout bar above the dock, and checkout follows the desktop's four steps (Cart, Address, Review, Payment) with the same numbered stepper under the title: done steps turn red with a check and link back, the current step is red, the rest grey. Address adds a new address in a bottom sheet, the discount code is on Payment as on desktop, and each step ends in a sticky bar with the total and Continue, or Pay on the last step. Mobile checkout matches the order and wallet records: Sara has $498.50 at checkout, $250 comes from the wallet and $846.99 by card, leaving $248.50. A second mobile row, above the first, adds the Categories tab (redesigned 16 Dec: sticky department tiles, dark department hero, quick-pick bubbles, bento groups, brand wordmarks, trending rail), the Account tab (profile, wallet, quick counts, every panel page, seller panel, Become an admin, sign out), Search before and while typing, Notifications with filters and mark-all-read, Sign in and Create account (email and password, email code, Google, Telegram), and the account panel: Orders, Order detail with package progress and cancel, Wallet with top-up and history, Favorite lists, Recently viewed, My reviews (rate and post), My questions, Addresses with an add-address sheet, Requests (Become an admin form) and Profile and security. The bottom menu, search box, bell and heart now open these mobile screens.
- Seller storefront (/s/\[seller\]): done on 16 Dec for TechHaus, desktop and mobile. A plain white store card (no cover image and no Follow button, per the owner on 16 Dec) with the logo tile, name, Verified seller badge, city and start date, and Share; five trust figures (4.8 from 2,316 ratings, 96% happy buyers, 1-day shipping, 1,940 sales, 2-hour replies); Products, Reviews and About. Products uses the product list layout with store categories (All 212, Phones 96, Laptops 44, Audio 38, Wearables 22, Accessories 12), the shop's brands and stock per card. Reviews are about the seller (packing, speed, answers) with a rating breakdown, 96% happy buyers and 0.4% cancelled. About lists shipping from Erbil, 7-day returns, the 1-year seller warranty, reply time and Ask TechHaus a question. On mobile the three sections are tabs and the categories are chips. The seller name on the product page (best offer and other offers, desktop and mobile) now opens the storefront. Become a seller and About: done on 16 Dec, desktop and mobile. Become a seller is an account-panel page for a buyer (Ali Hassan, Baghdad) in five parts with a done marker each: Your store (name 3 to 40 characters, logo, description 20 to 160), What you sell (up to 3 categories, condition, starting size), Contact and location, Identity (national ID or passport, number, front and back uploads; checked and not kept; only that they were provided is stored) and Payouts (account holder, bank, IBAN starting IQ with 23 characters; 5% commission, no monthly fee). Send lists every missing item in a red box; once valid it shows Request sent with Sent, In review and Approved, approved on its own in about 10 seconds in demo mode. On mobile the five parts are steps with a red progress bar and a Continue bar that checks each step. About: the one-catalog, many-sellers pitch with the price-tag picture, four figures, six features, and the stack (client, server, quality); the page ends there (the owner removed the Nothing here is for sale band on 16 Dec). 404 and no-results: done on 16 Dec, desktop and mobile. Page not found: an open empty box with a tilted red 404 tag, "We can’t find that page", a search box, Go to the home page and Track an order, then Browse a category (six tiles) and Popular right now (four products); on mobile the bottom menu shows no active tab. No search results (for "nova x21 pro max"): the query stays in the search box, Did you mean nova x12 pro max, the filters that hide results (Used, $300 to $600) with remove and Clear filters, three tips (check the spelling, use fewer words, remove a filter), Closest matches (four products) and Popular searches. RTL Home finished on 16 Dec: below the hero, categories and flash deals it now has the trust strip, best sellers (ranked), fashion with tabs, the amber used-deals band with grades (like new, good, fair) and savings, new arrivals, recently viewed, top brands with the navy brand card, and a Persian footer with Persian selected; all in Vazirmatn with Persian digits. The frame stays in the Home states group and is 1735 px tall so it does not cover the storefront row; the rest of the 4636 px page scrolls inside it. Mobile seller panel: done on 16 Dec, 8 screens in a third mobile row (y -3100) with the same Karimi Tech data as desktop, opened from the Account tab's Seller panel row. Dashboard: store card, a dark December sales card with a 30-day bar chart (best day 28 Nov), four figures (to handle, available, pending, commission), a To do list and a Manage menu. Offers: Add an offer with catalog search and Sell this, status chips, and per offer the price, buy-box state, a stock stepper and a visible-to-buyers switch. My products: submit a new product (category, title, photos), status chips, notes per status, and Fix photos and resubmit on a rejected one. Packages: To handle, On the way and Done tabs with Start checking and Mark as sent. Wallet: available balance, pending and commission, a withdraw form (minimum $20, All, up to the balance) and per-sale earnings with chips, plus payouts. Questions: Waiting and Answered tabs with an answer box. Reviews: rating breakdown, reply rate, filter chips and a public reply box. Store profile: logo, name, description, contact, city, ships within, main categories, a live preview and Save (no store link field). Mobile admin panel: done on 16 Dec, 11 screens in a fourth mobile row (y -4900) with the desktop data, for the Super-admin, so the Account tab does not link to it; the screens link to each other through the admin dashboard. Dashboard: auto-processing status, a dark sales card ($49,665.80, 5% $2,483.29) with the 30-day chart, four figures, Needs you, packages by status, free-tier usage bars (amber at 70%, red at 90%) and a Manage menu. Pending products: each submission with its duplicate match and differences in amber, Merge, Approve as new, Reject with a reason, and Undo. Order SA-10482: packages with a four-step bar, Move to the next step, Cancel and Refund with a confirmation, payment and an activity log. Requests: Waiting and Handled, type chips, a Make Super-admin action for admin requests. Settings: auto-processing switch and interval, commission and shipping with live examples and limits, a Save bar and history. Catalog: category editor with names in four languages and filters, the tree, and brands with switches. Users: search, type chips, an expanding card with account facts, Super-admin status, Block with a reason and Unblock. Finance: four figures, where the money went, commission by seller and the ledger. Discount codes: a New code form with checks, state chips and live switches. Moderation: reports with Hide and warn, Hide or Keep, automatic checks and hidden posts with Restore. Home page content: slides and sections with move up, move down and on/off, flash deals with remove, and a Publish bar. All planned screens are now designed.
- Admin panel: done on 15 Dec, all 11 screens. Dashboard, Pending products, Order handling, Requests and Settings were checked and fixed: the pending queue is now a row above the product so nothing leaves a gap, Settings history sits under the settings, and the Requests buttons no longer wrap. Added Categories and brands (tree plus a form with a name in all four languages, list filters and a menu icon), Users and sellers (expandable rows with roles, password reset and block with a reason), Finance (where the money went, commission by seller, the ledger with type filters), Discount codes (inline new-code form, usage bars, pause switches), Moderation (reported reviews and questions, automatic checks, recently hidden) and Home page content (carousel slides, section order, flash deals, publish)..
- Second round on 15 Dec, done: adding an address is a modal (checkout Address step and the Addresses page share it, with the panel's Erbil data); the discount code moved from Review to Payment and changes the card amount; Favorite lists drops the side column for list chips over a four-column grid, so nothing leaves an empty gap; the store link is gone from the store profile and the seller request; Become an admin is in both panels' side menus, the overview tile and a request form on Requests. Motion is specified for code, not drawn.
- Header popovers on desktop: done on 16 Dec. On Home the bell opens a notifications dropdown (400 px card under the bell) with the five latest notifications from the Notifications page, All and Unread chips, Mark all as read (which also clears the bell's red dot), each row linking to its order, wallet, product or question, and See all notifications at the bottom opening the Notifications page. On the Product page the cart icon opens a mini-cart instead of going straight to the Cart page: the same three items as the Cart page (Nova X12 Pro from TechHaus, Aurel headphones used from SecondLife, Lumo bulb from Mobile Hub) with remove, a $1,092.00 subtotal, a note that shipping, discount codes and the wallet are applied at checkout, an Edit cart link and one main button, Proceed to checkout, which opens the Address step; with nothing left it shows an empty state with Continue shopping. The cart badge there now reads 3. Both open with a short fade and close on a second click or a click outside. The Notifications state now names the store Karimi Tech.
- Demo guide removed on 16 Dec at the owner's request: visitors explore the site on their own. Both Demo guide frames are gone and the frames after them moved up to close the gaps. Page not found keeps Go to the home page and Track an order; About's main button is now Start shopping on desktop and mobile; the admin side menu and the mobile Account tab no longer link to it; Demo store in the top bar is plain text.
- Admin tables cleaned up on 16 Dec (desktop). Pending products: the side-by-side comparison uses the main table style with no cream cells; a row that differs gets a grey Differs tag under its label and bold values. Users and sellers: the open account shows one white bordered card under its row, in three divided sections: Account (signed in with, email with a verified check, phone, last active in a 2 by 2 grid), Access (Seller and Super-admin status as divided rows, then the Super-admin note) and Actions (password reset, Block account with a block icon, Unblock); blocking asks for the reason in a white bordered box. No grey row tint and no pink fill.
- Category requests and Requests colours, 16 Dec, desktop and mobile. On mobile the request form is a grey box under Category on My products, admin Requests has a Category chip with the same RQ-2042 and now lists all 10 requests (it was missing two returns), the admin dashboard says 10 waiting, 2 need you, and Settings lists category requests under Always waits for you. On My products, the Submit a product form has "Can't find your category? Request a new one" under Category: a white bordered box asks for the category name (2 to 40 characters, required), where it goes (Wearables, Phones, Laptops, Audio, Home, Fashion, Beauty, Sports, Books or a new top-level category) and what the seller will list there; Send request then shows "Category request sent" with a note that the seller is notified when it is added. Admin Requests has a New category filter and type label, Karimi Tech's request RQ-2042 for "Smart rings" under Wearables, and Add category or Reject; it always waits for a person. The Requests count is 10 in every admin side menu, and the dashboard's Needs you shows Requests only you can approve, 2 (13 in all). The Requests table has no cream left: Returns use a grey label, Waiting for you is a white label with a red dot, and the admin row has no tint.
- Mobile admin cleanup, 16 Dec. Full-width buttons in vertical stacks (Merge into the existing product, Hide and warn the author, Save category, Move to the next step, Block account, Unblock account) had collapsed to 18 px; they are now 48 px like the buttons beside them. In code, a flex: 1 button inside a column stack needs a fixed min-height. Settings' Discard and Save are the same width (104 px). No cream fills: the duplicate match on Pending products, the reject, block and refund reason boxes and the Always waits for you box use the page grey; report reasons and the Return type label are grey; Waiting for you is a light red label; differing values are bold instead of amber. Order and discount status labels (Checking, Pending, Paused) keep their status colour.
- Missing pages built, 16 Dec. Admin Orders list (desktop and mobile): search by order, buyer or seller, status chips (All 312, Paid, Checking, Sending, Partly delivered, Delivered, Cancelled, Return requested), one row per order with each package’s seller and status, total and status label; the admin menu’s Orders and the dashboard open it, and the order page’s back button returns to it. Mobile Forgot password: its own screen in three steps (email, 6-digit code with Change email and Send a new code, new password with strength bars and repeat), then a done screen; Sign in’s Forgot password link opens it. Invoice INV-10482 (desktop print page and mobile screen) from the order’s Invoice button: billed-to address, items by seller, totals, wallet and card payments, balance due $0.00, Print, Download PDF and Share. Language menu: the EN button on desktop Home opens a dropdown of English, Persian, Arabic and Kurdish (Sorani) with native names, and the mobile Account tab’s language row opens the same list as a bottom sheet; Persian opens the right-to-left Home. Right to left: a Persian mobile Home and a Persian desktop Account overview, mirrored, in Vazirmatn with Persian digits; hidden labels use a clip style because an off-screen offset made the right-to-left page scroll sideways. Emails (new row under the admin panel): verification code, password reset, order confirmation for SA-10482, package shipped with the 4-step progress, and return approved with the wallet refund.
- Payment bank check removed on 16 Dec at the owner’s request: there is no Processing or 3D Secure screen in the design. Pay goes straight to Order placed or Payment failed, on desktop and mobile.
- Product admin role removed on 16 Dec at the owner’s request; Super-admin is the only admin role. Admin Requests (desktop and mobile): a Become an admin request has no role choice; it shows a note that approving makes them a Super-admin, and the button reads Make Super-admin. Users and sellers: the Product admin switch became a read-only Super-admin Yes or No, Maya Rahimi is a Super-admin, and the note says admin access comes only from an approved Become an admin request. The user’s Requests page (desktop and mobile) says an approved request makes you a Super-admin. Rejected-product notes say “Reason from the admin”.
- Catalog finished on 16 Dec, desktop and mobile. Every Catalog page has the same section links: All products 12,400, Pending 3, Categories and brands 17, Product types 4. Product types: four type cards (Phone, Laptop, Audio, General) with field and category counts, then the selected type’s categories and a fields table (kind, unit or choices, Required, Filter and Translated switches, remove) and an Add a field form that refuses an empty or duplicate name and a choice field with fewer than 2 choices; New type and Save type. All products: search, status chips (All, Live, No offers, Hidden), one row per product with category, type, offers from a price and a status label, a hide or show button, and an edit row with title, brand, category, the type’s fields and Open product page. On mobile, types are chips with Required, Filter and Translated tags per field; products are cards with Open and Hide from store.

## Architecture and repository

A pnpm-workspace monorepo holds two independent apps that talk only over a documented REST API; the root holds docs, Claude config and CI.

**Stack**

| Layer | Choice |
| --- | --- |
| Client | Next.js (App Router), TypeScript, Tailwind CSS, shadcn/ui (restyled), TanStack Query, react-hook-form + zod, nuqs, next-intl, Pusher JS, Leaflet, Motion for React (animation) |
| Server | Express.js, TypeScript, Mongoose, zod validation, Nodemailer (Gmail SMTP), Stripe SDK, Pusher, Upstash QStash, translation client |
| Database | MongoDB Atlas (free tier, via the Vercel integration); transactions for money movements |
| Files | Vercel Blob for product, review and avatar images |
| API contract | OpenAPI spec generated from the server's zod schemas; the client generates its types from that spec (no shared code) |
| Tests | Vitest on both apps; Supertest + in-memory MongoDB for the API; Testing Library for components; Playwright for a few end-to-end smoke flows |

**Repository layout**

```
store-app/
├─ CLAUDE.md                 project rules for Claude (sources of truth, commands, task workflow)
├─ .claude/                  settings, commands, skills
├─ GLOSSARY.md               domain terms
├─ tasks/                    PRD copy, build plan (one file per phase), implementation plan
├─ docs/
│  └─ decisions/             short architecture decision records
├─ .github/workflows/ci.yml
├─ apps/
│  ├─ client/                Next.js
│  │  ├─ CLAUDE.md          client rules: stack, folders, design rules
│  │  └─ src/
│  │     ├─ app/            routes and layouts only
│  │     ├─ views/          page-level screens composed from widgets
│  │     ├─ widgets/        large sections: header, product rail, filters panel
│  │     ├─ modules/        feature logic per domain: api hooks, schemas, state
│  │     ├─ components/     reusable composed components: product card, price
│  │     ├─ ui/             restyled shadcn primitives
│  │     ├─ lib/            api client, query client, utils, pusher
│  │     └─ i18n/           next-intl config and messages (en, fa, ar, ckb)
│  └─ server/                Express
│     ├─ CLAUDE.md          server rules: stack, folders, API rules
│     └─ src/
│        ├─ modules/        one folder per domain: routes, controller, service, model, schema, tests
│        ├─ jobs/           auto-processing handlers (QStash callbacks)
│        ├─ lib/            db, mailer, stripe, pusher, qstash, translate, blob
│        ├─ middleware/     auth, roles, rate limit, errors, i18n
│        └─ seed/           demo data
├─ package.json              workspace scripts only
├─ pnpm-workspace.yaml
└─ .gitignore                includes graphify-out/
```

**Server domains**

auth, users, sellers, catalog (categories, product types, attributes, brands, products, variants), offers, search, cart, checkout, orders, payments, wallets and ledger, discounts, reviews, questions, lists, visits, notifications, requests, jobs, settings, admin reports, uploads.

**Agent tooling**

- Graphify builds a knowledge graph of the repo; its output folder `graphify-out/` is git-ignored.
- Ponytail runs in your local Claude Code to keep each task's code minimal. It does not run in cloud sessions, so tasks that need it run locally.
- Context7 is used for current library docs on every task that touches a library API.

## Services and credentials

Every external service has a free tier; you create the accounts and give me the values in phase 1, kept only in `.env` files that are never committed.

| Service | Used for | Values needed | Setup notes |
| --- | --- | --- | --- |
| MongoDB Atlas | Database | `MONGODB_URI` (dev); production via Vercel integration | Free cluster for local dev |
| Gmail SMTP | Codes, order and request emails | `SMTP_USER`, `SMTP_APP_PASSWORD` | Needs 2-step verification and an app password |
| Google OAuth | Sign-in | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Redirect URIs for localhost now, production later |
| Telegram Login | Sign-in | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME` | Bot from BotFather; `/setdomain` needs a public domain, so a tunnel is used in dev |
| Pusher Channels | Real-time updates | `PUSHER_APP_ID`, `PUSHER_KEY`, `PUSHER_SECRET`, `PUSHER_CLUSTER` | Sandbox (free) plan; private channels with server auth |
| Upstash QStash | Delayed auto-processing jobs | `QSTASH_TOKEN`, `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY` | Free plan; in dev, the local QStash server or a tunnel |
| Stripe | Checkout and wallet deposits | `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET` | Test mode only; Stripe CLI forwards webhooks in dev |
| DeepL API Free | Content translation | `DEEPL_API_KEY` | Provisional choice; Kurdish support to confirm |
| Vercel Blob | Images | `BLOB_READ_WRITE_TOKEN` | Created in phase 10 (deployment); local dev uses the same store or disk |
| OpenStreetMap / Nominatim | Map and address search | None | Provisional; respect the 1 request/s policy, search via the server |

I'll give a step-by-step setup guide for each service in the task where it is first needed.

## CI and quality

Every pull request runs three required checks on both apps; a PR cannot merge unless all six pass.

| Check | Client | Server |
| --- | --- | --- |
| Type check | `tsc --noEmit` | `tsc --noEmit` |
| Format check | Prettier `--check` (with Tailwind class sorting) | Prettier `--check` |
| Tests | Vitest (components, hooks, utils) | Vitest + Supertest against in-memory MongoDB |

- One GitHub Actions workflow, a job matrix of app × check, pnpm cache, runs on pull requests and pushes to `main`.
- ESLint runs locally and in a pre-commit hook (lint-staged) but is not a required CI check, as you asked for three.
- Minimum coverage targets: money, ledger, orders and jobs modules at 90% lines; the rest at 60%.
- Branch protection on `main`: required checks, PR review, no direct pushes.

## Deployment

Production runs on two Vercel Hobby projects from the same repo, with every other service on its free plan, for a monthly cost of $0.

**Task A: server**

1. Create a Vercel project with root directory `apps/server`; Express runs as a Vercel function.
2. Add MongoDB Atlas from the Vercel Storage page, then Vercel Blob; both inject their env values.
3. Add the remaining server env values (SMTP, OAuth, Pusher, QStash, Stripe, DeepL, client URL, secrets).
4. Point the Stripe webhook and QStash callbacks at the production server URL.

**Task B: client**

1. Create a second Vercel project with root directory `apps/client`, with env values for the server URL, Pusher key and cluster, and Stripe publishable key.
2. Configure the `/api/*` rewrite to the production server.
3. Keep the Vercel GitHub integration on so its bot comments on every PR with the preview link; the PR template carries the production link, and preview builds talk to the production API.

**Task C: verification and owner steps**

- Add production redirect URIs in Google Cloud and `/setdomain` for the Telegram bot.
- Send a real test of each email type through Gmail SMTP.
- Run the demo seed against production.
- Walk the site: buy as guest, sign in, pay by wallet and card, watch auto-processing, become a seller, list an offer, approve as admin.

**Free-tier watch list**

Vercel Hobby is for non-commercial use, which fits a portfolio demo. Limits to watch: Pusher daily messages and concurrent connections, QStash daily messages, Atlas 512 MB storage, Blob storage, DeepL monthly characters, and Gmail's daily sending cap. The admin dashboard shows the app's own daily usage for each.

## Phases

The work runs in 10 phases, starting with design; the build plan, one file per phase with small subtasks, is in `tasks/` and ends with green CI and a demo-able feature. Phase 1, design, finished on 16 Dec; phase 2, foundation, started on 16 Dec: the monorepo, both apps, their CLAUDE.md files and tasks folders are set up on branch chore/foundation.

*Diagram: Design comes first, then eight build phases each ending in a tested slice (build phases · 9 in order)*

Services are set up in the phase that first needs them, with a setup guide at that point.

## Open questions

These are deferred on purpose and do not block the foundation phase; each is settled before the phase it names.

- [ ] Translation service: DeepL Free is provisional. DeepL may not cover Sorani Kurdish, so confirm the choice, or a Kurdish fallback, before the catalog phase.
- [x] Map provider: Leaflet with OpenStreetMap, confirmed on 20 Dec.
- [ ] Yekan Bakh font files: you will provide them; until then RTL screens use a free stand-in.
- [x] English typeface: Plus Jakarta Sans, confirmed by the finished design on 16 Dec.
- [x] Free-tier limits for QStash and Pusher, confirmed on 23 Dec when the accounts were created: QStash Free allows 1,000 messages a day (a soft limit: Upstash gets in touch if usage stays above it), delays up to 7 days, and counts each retry as a message; the account is in the EU region. Pusher Sandbox allows 200,000 messages a day and 100 connections at once; the app is on the eu cluster.
- [x] Seed catalog: seven top categories, chosen on 18 Dec from the finished design: Electronics, Fashion, Home and kitchen, Beauty, Sports, Books, and Toys and kids. Phones, Laptops and Audio sit under Electronics. Used deals is a menu link to used offers, not a category.
- [ ] Pages with no frame: Help (contact us), Terms, Privacy, and the page a shared favorite list opens to. Build them from existing patterns (the About page and the Favorite lists page) when their phase comes.
