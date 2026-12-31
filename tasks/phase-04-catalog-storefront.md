# Phase 4: Catalog and storefront

Status: In progress

**Main task:** the shared catalog exists with demo data, and visitors can browse it: Home, search, product lists with filters, product pages, seller storefronts and the static pages.

**Done when:** a visitor finds the Nova X12 Pro from Home, from search and from a filtered list, compares its new and used offers, and opens TechHaus's storefront, on desktop and mobile, in English and Persian.

PRD: Catalog model, Shopping flows (Search, Listing and filters, Product page), Pages (Storefront), Design system. Frames: A v2 · Home, Product list, Product page, Seller storefront, About, Page not found, No search results, Home states; mobile row 1 and M-Categories, M-Search.

---

### 4.1 Owner · Pick the seed departments

Status: Done

- Output: the 6 to 8 top categories to seed, chosen from the design's departments; the PRD open question is ticked.
- Check: the list is written in the PRD.

### 4.2 Server · Languages on the server

Status: Done

- Output: `middleware/i18n.ts` reads the request locale from `Accept-Language` (the client sends the page's language with its first catalog call, 4.14); a helper returns a field in that locale with English as the fallback.
- Check: tests for a Persian value and for the English fallback.

### 4.3 Server · Product types and categories

Status: Done

- Output: `modules/catalog` models for product types (fields with kind Text, Number with unit or Choice, Required, Filter and Translated switches, and whether buyers pick it on the product page) and the category tree (names in four languages, slug, parent, icon, image, product type).
- Check: tests for the tree and for hiding a removed field.

### 4.4 Server · Brands

Status: Done

- Output: brand model (name, slug, logo, categories).
- Check: unique slug test.

### 4.5 Server · Products and variants

Status: Done

- Output: translated fields stored as `{ en, fa, ar, ckb, source, edited }`; product model (title and description per language, images, brand, category, field values, status draft, pending, live, rejected or merged, createdBy) and variant model (axis values, SKU).
- Check: tests for status values and variant uniqueness.

### 4.6 Server · Stores and offers

Status: Done

- Output: store model (name, slug made from the name, logo, city, start date, rating figures) linked to its owner, with a built-in "Dukan" store that has no owner and is created by the seed; offer model (store, variant, condition New or Used with grade, price, compare-at price, stock, handling time in days, warranty in months, used photos and note, paused).
- Check: tests for the slug and for the used-grade values.

### 4.7 Server · Demo catalog seed

Status: Done

- Output: four product types (Phone 10 fields, Laptop 8, Audio 6, General 5; the fields are those of the admin Product types frame, also where the Product page frame shows others), the chosen categories, brands, products and new and used offers from TechHaus, SecondLife, Mobile Hub and Dukan, including Nova X12 Pro, Aurel headphones and the Lumo bulb, with the prices on the frames; products already translated.
- Check: the seed runs twice without duplicates; figures match the Product page frame.
- Built: `seedCatalog` in `seed/catalog.ts`, run by `pnpm --filter server seed`: 34 categories, 23 brands, 55 products, 74 variants and 122 offers. A product is one model ("Nova X12 Pro"); storage and colour are its variants. Pictures are the flat drawings of the design, stored as SVG data URLs. The product model gained `rating`, `ratingCount` and `soldCount`, because the cards and sorts need them. Colour and storage have more choices than the Product types frame, to cover the products on the other frames. The frame's ReNew Store offer (Used, like new, $720) belongs to Dukan, and only categories with products are seeded.

### 4.8 Server · Categories and brands API

Status: Done

- Output: `GET /api/categories` (tree with counts) and `GET /api/brands`.
- Check: Supertest tests.
- Built: `modules/catalog/catalog.routes.ts`. A count is the live products in a category and everything below it. Brands come best-selling first with their category slugs, for "Top brands in Electronics" in the mega menu.

### 4.9 Server · Product list API

Status: Done

- Output: `GET /api/products` with filters (category, brand, price range, condition and grade, color, store, rating, in stock, discount, the type's filter fields), the seven sorts, pagination and counts for each filter.
- Check: tests for each filter and sort.
- Built: `modules/catalog/product-list.ts` (logic) and `products.routes.ts`. Filters that take several values repeat (`brand=nova&brand=orra`); the type's fields are `field=storage:256gb` or `field=battery:4000-5000`, and colour is the one field that works without a category. Condition and grade are one filter (new, used, like_new, good, fair). All offer filters must hold for the same offer, and the card shows the best offer that passes them, a new one first. A filter's counts ignore that filter itself. Best match is best selling until search arrives (4.11). Pages hold 12. Products got a `viewCount` for the Most viewed sort; the seed fills it and 4.10 counts page opens.

### 4.10 Server · Product detail API

Status: Done

- Output: `GET /api/products/:slug` with variants, offers split New and Used and sorted by price, the best offer (lowest price in stock and not paused; ties go to the higher store rating, then the shorter handling time), specs grouped from the type, and similar products; each call adds one to the product's `viewCount`.
- Check: tests for the best offer, its tie rules, no offer in stock, and used offers' own photos.
- Built: `modules/catalog/product-detail.ts`, with the route in `products.routes.ts`. Offers sit under their variant as `new` and `used`, cheapest first with sold-out ones last, and the buy box offer has `best: true`. Product types have no groups, so specs are one list in the type's order, as on the frame; the fields the buyer picks (colour, storage) are in `axes`, not in the specs. Similar products are up to 5 in-stock best sellers of the same category, filled up from the categories above it.

### 4.11 Server · Search API

Status: Done

- Output: Atlas Search indexes created by a `search:indexes` script (products in all four languages with typo tolerance; stores, categories and brands); `GET /api/search/suggest` (grouped), `GET /api/search/did-you-mean`, search inside `GET /api/products?q=`; Persian and Arabic digits normalised; popular searches; a signed-in user's last 10 searches with clear.
- Check: tests check the built search pipelines and the 10-item cap; a manual check against Atlas finds "nova x12" from "nova x21" and from a Persian query.
- Built: `modules/search`, with two Atlas indexes: products (title in four languages) and stores. A free cluster allows three and one slot was taken, so brands and categories are matched in the server by the start of their words, without typo tolerance. Typos (one a word) are allowed only when nothing matches as typed; did-you-mean then gives the two closest titles. Suggestions group the products found with the categories, brands and stores they are in, matching names first, as on the Search typing frame. `GET`, `POST` and `DELETE /api/search/history` hold the recent and popular searches: the client posts a search once, on Enter (4.16), and only searches that match the catalog count as popular.

### 4.12 Server · Store page API

Status: Done

- Output: `GET /api/stores/:slug` with the store card, trust figures, store categories with counts and brands.
- Check: tests with TechHaus.
- Built: `modules/stores/stores.routes.ts`. Stores got `soldCount` and `replyHours`; shipping time is the average of the store's offers. Cards now carry `stock` ("12 in stock", "19 left"). The frame's About text needs a store description, which no subtask adds yet (4.24). Categories are the level below the departments. The store's products come from `GET /api/products?store=`. Counts are those of the demo catalog, not the frame's 212.

### 4.13 Server · Home content API

Status: Done

- Output: a home content model (hero slides, sections in order, flash deals with an end time) seeded from the Home frame; `GET /api/home`.
- Check: test returns the sections in order.
- Built: `modules/home` and `seed/home.ts`. The answer holds the slides (with a price tag each for new, like new and good), the order of the sections and the flash deals; the product rails load from `GET /api/products` (4.17, 4.18). Slides, flash deals and the order of the sections are those of the Home frame (used deals come after fashion, unlike the PRD's list); the category rails are only in the PRD. Flash deals end 7 days after the seed runs, and are then null.

### 4.14 Client · Product pieces

Status: Done

- Output: the API client sends the page's language as `Accept-Language`; `components/` Clean float product card, compact card, Price (`bdi`, tabular figures, rolls to new values), rating, brand wordmark tile.
- Check: matches the UI kit and Home cards; the heart is shown but saving comes in phase 7.
- Built: `product-card`, `compact-card`, `price`, `rating` and `brand-tile` in `components/`, shown with live products in the Product pieces section of `/dev/ui`. The used price sits on the picture as "Used from $640" (Product list frame), next to the seller count. Whole-dollar prices drop their cents everywhere ($899), like the frames. The brand tile shows only the name: the API has no "Official store" figure. The flash deal and used deal versions of the card come with their sections (4.17, 4.18).

### 4.15 Client · Category menu

Status: Done

- Output: the header's second row (All categories, category links, Used deals in red) and the categories mega menu.
- Check: matches the Home states Categories mega menu frame.
- Built: `category-nav` and `category-menu` in `widgets/header`. Pointing at a department, the arrow keys or a tap shows its categories; a "See all in …" link, not on the frame, opens the department itself. The promo says up to 25%, the biggest laptop and audio discount in the demo catalog, not the frame's 30%. The delivery address chip waits for addresses (phase 5); "Sell on Dukan" is left to the footer. The links lead to pages built in 4.19.

### 4.16 Client · Search

Status: Done

- Output: header search with a grouped dropdown (250 ms debounce, recent and popular when empty, Enter opens `/search?q=`); mobile Search before and while typing.
- Check: matches the Home states Search frames, M-Search and M-Search-Typing.
- Built: `widgets/search` (the panel is shared) and `modules/search`. Arrow keys move through the results, Esc closes. On mobile the pill of every header opens a full-screen search, not a page, because `/search` is the product list. Counts are the products found, and a category or brand with some opens `/search?q=…&category=…` (or `&brand=…`), which 4.19 must read; 4.19 also fills the box from `?q=`. `DELETE /api/search/history?q=` was added to remove one recent search. The flash deals line shows the biggest real discount.

### 4.17 Client · Home, top half

Status: Done

- Output: hero carousel (4.5 s, dots), Used box and For sellers box, Shop by category, trust strip, flash deals with countdown.
- Check: matches A v2 · Home down to flash deals.
- Built: `views/home`, in the section order of `GET /api/home`. Slides stop for good on a pick or keyboard focus. The hero picture's circle is page grey, the rule for every product picture, not the frame's white. Left out because the data does not exist: the badges on category tiles and the share-sold bar on flash deals. The timer counts total hours (a week of deals starts at 168), and the arrows show only when the deals do not all fit. Mobile Home's header shows the wordmark where Deliver to goes (phase 5).

### 4.18 Client · Home, bottom half and mobile

Status: Done

- Output: used deals, best sellers, fashion tabs, new arrivals, category rails, top brands (3.5 s rotation); the mobile Home.
- Check: matches A v2 · Home and mobile Home.
- Built: product cards gained `grade` and `newFromCents` in the API for the grade label and the saving. Mobile shows only the sections of M-Home: slides, five categories, flash deals, Used box and four best sellers. Sections load their products when they are about to scroll in. Fashion tabs are the catalog's (no Kids category exists); its cards show rating and sellers, not swatches and sizes. New arrivals say New, not a day. Brands have no tagline. Recently viewed comes in phase 7.

### 4.19 Client · Product list, desktop

Status: Done

- Output: `/search`, `/c/[category]`, `/b/[brand]` with filters sidebar, removable chips with Clear all, sort bar, grid and pagination; all state in the URL with nuqs.
- Check: matches A v2 · Product list; the back button restores filters.
- Built: `views/product-list`, `widgets/filters` and `modules/catalog/use-list-filters.ts`; the URL uses the names of `GET /api/products`. Each change is one Back step. Condition is All / New / Used, because nothing is picked at first. Added from the PRD: sellers, and every filter of the category's type (a slider for numbers). Rating offers 4+ and 3+. Left out because the data does not exist: shipping per card and a colour dot for colours outside the demo catalog (they show grey). "Sold by Dukan" is the Dukan box under Sellers. With only used products listed, cards are the used deal cards of Home. The header's search box shows the open search. A category or brand that does not exist gives the default 404 page until 4.25, which also adds the full No results page. Category and brand pages have no browser-tab title of their own yet: names load in the browser.

### 4.20 Client · Product list, mobile

Status: Done

- Output: mobile list with the filter and sort bottom sheets and the swipe row of chips.
- Check: matches mobile Product list, Sort sheet and Filter sheet.
- Built: the same view and filter panel under 1024 px, so tablets get the sheets too. The sheet applies each change at once, like the frame. Load more keeps the page in the URL, so a reload or Back shows the same products. Sorting has the PRD's seven choices, not the frame's "Biggest discount". Categories come last in the sheet; they are not on the frame. Left out because the API has no such filters: free delivery and top sellers.

### 4.21 Client · Product page, top

Status: Done

- Output: `/p/[slug]` with gallery and zoom, variant selectors, New / Used toggle, buy box and other sellers (Add to cart comes in phase 5); seller names link to the storefront.
- Check: matches the top of A v2 · Product page.
- Built: `views/product`. The page opens on the variant with the lowest price in stock; a pick always lands on a variant that exists, so it can change another pick (only Graphite comes in 512 GB). A sold-out choice lists the variants in stock. The condition is in the URL, and used deal cards open on it. Variants got an optional `image` in the model, the API and the seed (run the seed again to see it), so a colour shows its own picture. Other sellers have Choose, as on the mobile frame, on desktop too; Add to cart comes in phase 5. The condition note is grey, not the frame's cream (design rules). Left out because the data does not exist: the arrival date and Deliver to (phase 5), and Add to a list (phase 7).
- Then: the card's picture moves to the product page (React's `ViewTransition`; the skeleton shows that picture while the product loads; browser Back does not animate). The section links underline the one picked. The browser tab names the product, and the category, brand and store pages too; that request counts as one view an hour per language. The colour report was checked on seven products, new and used, on desktop, and on the Nova X12 Pro on mobile: every pick changed the picture, so nothing was changed for it. Opened in Arabic and Kurdish at 320 to 1440 px. Price history is now 7.15 and 7.16.

### 4.22 Client · Product page, sections and mobile

Status: Done

- Output: description, spec table, similar products; the mobile product page with its sticky header.
- Check: matches A v2 · Product page and mobile Product page (reviews and questions come in phase 7).
- Built: in the same view. Highlights are the first four specs. On mobile the header shows Share in place of the bell, the description opens with Read more and the specs after the first five with Show all. Between 768 and 1279 px, which have no frame, the top has two columns. Left out: price history, which is on the frames but has no subtask and no data. The mobile bar with Add to cart comes in phase 5, Recently viewed in phase 7.

### 4.23 Client · Categories tab

Status: Done

- Output: mobile `/categories` with department tiles, dark hero, quick-pick bubbles, bento groups, brand wordmarks and trending rail.
- Check: matches M-Categories.
- Built: `views/categories`; the open department is in the URL, so Back returns to it. Pictures come from the API: a category without one gets that of its best-selling product. From the real data instead of the frame's texts: "13 on sale" for the promo label and the types for the promo line. Brand tiles have no "Official store" line, and there is no All brands link (no such page). Large screens, which have no frame, show the same page as a centred column.

### 4.24 Client · Seller storefront

Status: Done

- Output: `/s/[seller]` with the plain store card, five trust figures, Products and About (Reviews comes in phase 7); mobile with tabs and chips.
- Check: matches A v2 · Seller storefront and M-Store for TechHaus.
- Built: `views/store`, on the product list of 4.19 with the store fixed, so every filter and sort works there. Stores got a `description` in four languages (seeded; run the seed again to see it) and the API a `warrantyMonths`. Cards show the stock instead of the sellers. Share opens the device's share sheet, or copies the link. Differences from the frame: "sales", not "in the last year"; the longest warranty, not one for every item; no "Ask a question" (questions belong to products, phase 7). City names are shown as stored, in English.

### 4.25 Client · About, Page not found, No results

Status: Done

- Output: `/about`, the not-found page and the no-results state on the list page (with Did you mean from the search API), on desktop and mobile.
- Check: matches their frames.
- Built: `views/about`, `views/not-found`, `views/product-list/no-results.tsx`. Any unknown address gives Page not found with status 404; a category, brand or store that does not exist shows the same page with status 200, because its name is only looked up in the browser. No results shows for a search; an empty category keeps its filters beside it. A search with a typo already lists the corrected products, so Did you mean appears when the filters hide those. Closest matches are the same search without the filters, then popular products when there are fewer than four. About shows the real numbers and the prices of Home's first slide.

### 4.26 Client · Help, Terms and Privacy

Status: Done

- Output: `/help`, `/terms`, `/privacy` built from the About page pattern (no frames exist).
- Check: linked from the footer; pass the no-sideways-scroll test.
- Built: one view, `views/info`, for the three pages; the footer opens the right topic (`/help#returns`). The sign-in pages link to them too, and the footer got About Dukan. Contact us has no address yet: it says there is no support team.

### 4.27 Client · Persian pass

Status: Done

- Output: every page from this phase checked in `/fa`; fixes for any mirroring or overflow problems; all new routes added to the Playwright test.
- Check: matches the RTL Home and M-RTL-Home frames; the Playwright test passes for every route.
- Built: the Playwright test reads its routes from the folders, so the new ones were already in it (34 checks, English and Persian). Fixed: the footer's logo and store badges were on the left; the brand was cut off on used deals; units (inch, mAh, gram and others) are now words in the page's language; storage sizes and a few specs have Persian or Arabic digits (seed: run it again to see them); the Sort button on mobile has more room. Still in English: store and city names, sizes such as "44 mm" and the store badges. Arabic titles and descriptions in the seed still use 0 to 9.

### 4.28 Server · Header-link filters on the products API

Status: Done

- Output: `GET /api/products` gains what the four header links need, each validated with zod, in the OpenAPI spec and in the filter counts:
  - `minDiscount` (10, 20 or 25): the best offer's percent off its compare-at price is at least that.
  - `soldWithin` (7 or 30 days): with `sort=best_selling`, products rank by units sold in that window, counted from placed orders minus cancelled and returned items. Each card gets `soldInWindow` and `rankChange` (places up or down against the window before; `null` when new to the ranking).
  - `addedWithin` (1, 7 or 30 days): products created in that window.
  - On discounted cards, `claimedPercent`: units sold in the last 7 days ÷ (those + stock left), the bar on Deals cards.
  - `GET /api/discounts/featured`: active, unexpired codes an admin marked "Show on Deals" (a new switch on the admin Discount codes page), for the Deals banner.
- Check: a Supertest test for each new parameter and the featured codes route; on the running server, `/api/products?discount=true&minDiscount=10`, `?sort=best_selling&soldWithin=7` and `?sort=newest&addedWithin=7` return the right products with matching counts; the seed has dated orders and products so each list is filled for the demo.
- Built: `modules/catalog/sales.ts` counts units per product (each window and the one before) and per offer (7 days) from packages; `product-list.ts` reads it only for lists that show it (`soldWithin`, `discount`, `minDiscount`). Cards carry `sales: { units, rank, change }` (not `soldInWindow` and `rankChange`) and `createdAt` for "New · 2 h ago"; `rank` is the place among every product sold in the window, whatever other filters are on. Steps are 10, 20 and 25%, not 20, 30 and 50: the catalog's deepest discount is 25% (owner, 26 Dec). Percent off is worked out in whole numbers, so 10% off is not 9%. `GET /api/discounts/featured` gives up to 5 codes, ending soonest first, with what the client needs to word them. The seed dates products and discount codes from the day it runs (products: the frames' 49 over the last 30 days, the rest about four months old; codes keep the admin frame's states), and switches Show on Deals on for SAVE10 and WELCOME5. The admin page's switch moved to 4.29.

### 4.29 Client · Header links open filtered product lists

Status: Done

- Output: the header's second row becomes All categories | Deals · Best sellers · Used & refurbished · New arrivals | Phones · Laptops … Sell on Dukan, the current one underlined in red; the footer's Shop column lists the same four. `/deals`, `/best-sellers`, `/used` and `/new` are the product list of 4.19 and 4.20 for the whole store, with the preset on (Has a discount; Best selling + this week; Condition Used; Newest + this month) and every filter still working. Each adds its own box at the top of the filter column (discount size 10, 20 or 25%; sold this week or this month; Used selected with the grades; added today, this week or this month), shown on mobile as a row of chips under the title. The preset shows as a chip; removing it opens `/search` with the other filters kept. All state stays in the URL, so Back and reload restore it. The admin Discount codes page (desktop and mobile) gets the Show on Deals switch that 4.28 added to the API (`showOnDeals`). Run `pnpm gen:api` first for the new fields.
- Check: matches A v3 · Deals, Best sellers, Used and refurbished, New arrivals (product list) and their four mobile frames, in English and Persian; on the running server every control changes the list and its counts (each filter, the page's own box, sort, pages, Load more, chip removal, Clear all), with no hard-coded products or numbers; the Playwright no-sideways-scroll test covers the four routes.
- Built: the four routes are the list view with a `preset` (`modules/catalog/presets.ts`); the preset's sort and window are defaults, so `/best-sellers` and `/new` stay clean URLs and only a change is written. The page's own box is a radio list first in the filter column and a chip row under the title on mobile (Used: the grade chips, and its Condition box keeps Used on, with All and New opening all products). Removing the preset chip opens `/search` with the other filters kept and the page's own box dropped; Clear all stays on the page and hides when only the preset is on. Deals shows Has a discount ticked and locked with "this page". The header row has Phones and Laptops only, as in the frame. The admin switch is an On Deals column on desktop and a Show on Deals row on mobile cards (not on ended codes); the frames have none. Differences: Any discount shows its count only while picked (the API counts the steps, not Any); the mobile header still says Search products, not Search deals. Every link that opened one of these lists as a search (Home's sections, the category menu, search suggestions, Categories, Page not found and No results) now opens its page; the Popular rows sort by all-time sales but link to this week's best sellers.

### 4.30 Client · Banners and card details for the header links

Status: Done

- Output: the slim banner over each list and the card details, all from the API: Deals has the flash-deal countdown from `GET /api/home` (`flashDeals.endsAt`, hidden once it ends) and the featured codes with Copy (copies to the clipboard, shows Copied with a check, and a toast); Best sellers has the ranking note for the chosen window; Used has the three grade pills; New arrivals has how many were added today. Cards: Deals show the percent off, units left and the claimed bar; Best sellers the rank (top 3 in red), units sold in the window and the up, down or New movement; Used the grade pill, the saving against the new price and the seller; New arrivals "New · 2 h ago" from the creation time. Numbers and lists animate on change (PRD Motion section); loading shows skeletons; an empty list shows the empty state with Clear filters.
- Check: matches the same eight frames in English and Persian, with Persian digits and relative times; the countdown ticks and disappears when the deals end; Copy puts the code on the clipboard and the code works at checkout; ranks, movement and claimed bars change when an order is placed and the list is reloaded.
- Built: `views/product-list/preset-banner.tsx` and a `detailed` card on the four lists (Home's flash band keeps its look). The countdown uses Home's, so with more than a day left it shows days and hours. Codes and grade pills show on desktop only, as in the mobile frames; Copied lasts 2 seconds. Best sellers' movement uses drawn triangles, not ▲▼. Server: a window's best sellers are listed in rank order, so equal sales no longer show ranks out of order (ranks 10 then 8). Differences from the frames: no "Updated every hour" (the ranking is live); the Used card shows the seller without the store rating, which cards do not carry; Used says the seller's photos and note show "when they add them", since both are optional; New arrivals' banner names the chosen window, not always 30 days.

### 4.31 Server and client · Compare up to 4 similar products

Status: Done

- Output: `GET /api/products/{slug}` says the product's type (`productType`), so only products of one type compare. A Compare button on the product cards of lists, search and similar products, and under the product page's buy box; a tray that keeps up to 4 products on this device (local storage) while the shopper browses, over the page's foot on desktop and above the dock on phones; the page `/compare` (design "Dukan compare page", option A · Table): the products with photo, price and Add to cart, then Price and sellers and Specifications, a green Best tag on the lowest price and best rating, and an Only differences switch. Phones compare two at a time, picked from a row of photos. A product of another type shows a toast with Start over; a fifth shows a toast.
- Check: add four phones from Smartphones, try a fifth and a laptop, open the compare page, switch Only differences, remove one; at 1440 and 375, in English and Persian, with no sideways scroll.
- Changed from the design: Best marks only price and rating, since specs don't say whether more is better; Add to cart is the red buy-box button; the Compare button sits only on cards where shoppers browse similar products (lists, search, similar products), not on Home's rails and deal bands. Adding a product from a card loads its page data once, which counts as a view.
