# Dukan QA test report, 2026-12-24 (guest pass)

## Fix status (2026-12-24)

- **Fixed:** B1, B2, B3, B4, B5 (fields marked; the one problems box stays, per the design), B8, B9 (no hydration error; redirect about 1.2 s on dev), B10, B12, B13 (missing product or store: not-found page, title and noindex; status stays 200 because the page streams), B15, B16, B18, B19, B20, B22, B23, B24.
- **Gone with the new catalog:** B11 (190 products everywhere) and B14 (Persian titles: Persian type word plus the model name).
- **Fixed later the same day:** B7 (a thin red bar along the top from the click until the next page arrives), B17 (`GET /api/auth/session` answers 200 for visitors, so a guest page logs no 401s), B21 (the reviews card says how many more buyers rated without writing).
- **Left as is:** B6 (photos, the owner's).

- **Who tested:** QA, guest only (no login credentials were given).
- **Pages tested:** home, all-categories menu, search (results, filters, sort, no-results), `/categories`, `/c/phones`, `/b/nova`, `/s/techhaus`, `/p/nova-x12-pro` (plus 3 other products), cart (desktop popover, mobile sheet, `/cart`), `/signin` (sign in and create account), `/forgot-password`, `/about`, `/help`, `/terms`, `/privacy`, 404 (made-up URL, missing product, bad list token). I also opened the guest redirects for `/checkout/*`, `/account/*`, `/seller/*`, `/admin`, `/invoice/SA-10482`.
- **Widths:** 1440, 1024, 820, 390, 360, 320, landscape 844 × 390.
- **Languages:** full pass in English. In Persian I checked home, product page and cart. Spot checks: Arabic (mobile home) and Kurdish (category page).
- **Also checked:** reduced motion, dark scheme (the site is light only and has no theme switch), keyboard tab order, colour contrast, and speed.
- **Time spent:** about 2 hours 25 minutes (17:36 to 18:02 browser time, plus writing the report).
- **Bugs:** 0 Critical, 1 High, 10 Medium, 13 Low (24 total).
- **Screenshots:** the browser tool can only write inside the project, so screenshots are in `c:\Users\Hp\Desktop\Stock-project\.playwright-mcp\qa\`, not in the scratchpad folder I was given.
- **Things to know:** the dev server was rebuilding while I tested (Fast Refresh logs, and the seed files are being edited). The API returned 500 for about 30 seconds at 17:42 and once more at 17:53. Catalog numbers (items per category, used offers, stock) changed during the session. I report data-count problems only where two pages disagreed at the same moment.

## 2. Bugs (most severe first)

### B1. Cart count and totals ignore an item that became unavailable (High)

- **Page:** `/cart`, cart popover and the "Added to your cart" sheet. Seen at 390 and 1440, English.
- **Steps:**
  1. As a guest, add Nova X12 Pro 256 GB Graphite from TechHaus (qty 2), the Dukan offer, and the Silver TechHaus offer.
  2. Wait until the TechHaus Graphite offer sells out (the demo sells stock every 10 s).
  3. Open `/cart` and the cart popover, and add any item on mobile.
- **Expected:** the unavailable line is clearly marked everywhere and left out of the item count. Badge, "Items (n)", subtotal and visible line prices all agree.
- **Actual:** `/cart` shows "No longer available" but still says "Items (4)" and "Total, 4 items $1,808". $1,808 leaves out the $1,798 line. The header popover lists the $1,798 line with no unavailable label, yet its subtotal ($1,866) does not include it. The mobile "Added to your cart" sheet says "4 items in your cart / Cart total $1,808". A buyer sees numbers that don't add up.
- **Screenshots:** `...\qa\cart-mobile.png`, `...\qa\pdp-share.png` (added sheet), `...\qa\bug-doubleclick-add.png` (popover)

### B2. Double-clicking "Add to cart" adds two units (Medium)

- **Page:** `/p/nova-45-w-fast-charger`, 1440, English.
- **Steps:** 1. Note the cart badge (4). 2. Double-click "Add to cart".
- **Expected:** one unit is added; the button is locked while the request runs.
- **Actual:** the badge goes to 6 and the charger is "Qty 2" in the popover. Tested once (it changes cart data).
- **Screenshot:** `...\qa\bug-doubleclick-add.png`

### B3. Home hero text overflows its card at 320 px (Medium)

- **Page:** home, 320 × 700, English.
- **Steps:** 1. Open `/` at 320 px wide. 2. Pick slide 2 or 3 (headphones or laptop).
- **Expected:** headline, product name and the "Compare offers" button all fit inside the card.
- **Actual:** the product-name line is pushed out of the top of the card, and "Compare offers" is cut off at the bottom and on the left. Fine at 360 and up. Retested on 2 slides.
- **Screenshot:** `...\qa\bug-hero-overflow-320.png`

### B4. `/categories` on desktop is a narrow mobile column with rows cut off (Medium)

- **Page:** `/categories`, 1440, English.
- **Steps:** open `/categories` at 1440.
- **Expected:** a desktop layout that uses the 1280 content width, like the other pages.
- **Actual:** the page is a column about 600 px wide in the middle with big empty sides. The "Top brands" and "Trending" rows are cut hard at the right edge of the column (the KITE tile and the #4 card are sliced), with no fade or arrows to show they scroll.
- **Screenshot:** `...\qa\categories-desktop.png`

### B5. Form errors are lumped into one box, not shown next to each field (Medium)

- **Page:** `/signin` (Sign in and Create account tabs), 1440, English.
- **Steps:** 1. Click "Sign in" with empty fields. 2. On Create account, enter an empty name, `bad@` and `abc`, then submit.
- **Expected:** each message sits under its own field, the field turns red, and the field gets `aria-invalid` and `aria-describedby`.
- **Actual:** all messages appear in one pink box above the button ("Enter your name. / Enter a valid email address. / Your password needs at least 8 characters."). Fields look unchanged and have no `aria-invalid`. The card also jumps upward when the box appears.
- **Screenshots:** `...\qa\signin-empty.png`, `...\qa\signup-invalid.png`

### B6. Product photos are served as full 630–666 KB PNGs, even as tiny thumbnails (Medium, speed)

- **Page:** home, product page, search, "Recently viewed". All widths.
- **Steps:** open `/p/nova-x12-pro` and check the network list.
- **Expected:** resized, compressed images (WebP or AVIF) at the size they are shown.
- **Actual:** `/products/nova-x12-pro-graphite.png` (630 KB) and `-silver.png` (666 KB) are 800 px PNGs. They are shown at 280, 160 and even 56 px. This was the largest file on the product page. LCP on the product page was 2.6 s warm and 4.6 s on first load.
- **Screenshot:** `...\qa\pdp-desktop.png`

### B7. Clicking a product card does nothing visible for 1.4–2.3 s (Medium, speed)

- **Page:** `/c/phones` to `/p/...`, 1440, English.
- **Steps:** 1. Open `/c/phones`. 2. Click a product card.
- **Expected:** the page changes, or a progress cue shows, within about 200 ms.
- **Actual:** the URL changed only after 2,257 ms (Nova X13 Pro) and 1,421 ms (iPhone 17 Pro Max). The page was usable after 5.2 s and 3.9 s. Still on `/c/phones` 600 ms after the click. Dev server, so slower than production, but this is the slowest interaction on the site.
- **Screenshot:** `...\qa\bug-nav-no-feedback.png`

### B8. Cart totals roll through wrong numbers for about 2 s after a change (Medium)

- **Page:** `/cart`, 1440, English.
- **Steps:** 1. Press + or − on a line. 2. Watch the package subtotal and the order total.
- **Expected:** totals update right away, or show a clear loading state.
- **Actual:** the quantity updates in 60 ms, but the totals count up or down over about 2 s and show false values on the way ($1,948, $2,536, $2,561). There is no loading cue. "Continue to address" stays clickable meanwhile.
- **Screenshot:** `...\qa\cart-qty-pending.png`

### B9. Guest redirect from protected pages is slow and throws a hydration error (Medium)

- **Page:** `/checkout/address`, `/checkout/result`, `/account/orders`, `/seller/dashboard`, `/admin`, 1440.
- **Steps:** as a guest, open any of these URLs.
- **Expected:** an instant redirect to `/signin?next=...`.
- **Actual:** the protected page's skeleton and title (for example "Delivery address · Dukan") show for 2–3 s before the client redirects. Every one logs "Hydration failed because the server rendered HTML didn't match the client" (`<main>` missing). Retested twice on `/checkout/address`. The owner's dev server was rebuilding at the same time, so please confirm after a clean restart.
- **Screenshot:** `...\qa\checkout-result-guest.png`

### B10. Footer "All categories" and "Brands" go to the wrong place (Medium)

- **Page:** footer on every page.
- **Steps:** hover over or click "All categories" and "Brands" in the footer's Shop column.
- **Expected:** `/categories`, and a brands page (or `/categories`).
- **Actual:** both go to `/search` (an unfiltered list of every product).
- **Screenshot:** `...\qa\help-desktop.png` (footer)

### B11. Catalog totals disagree between pages (Medium)

- **Pages:** home, `/categories`, `/about`, search no-results.
- **Steps:** compare the counts shown on each page.
- **Expected:** one number for the catalog size and one for the departments.
- **Actual:** search no-results says "Nothing in 170 items matches", while `/categories` and `/about` say 190 products. Home says "All 28 categories", while `/categories` says "5 departments" and the menu lists 6. The seed data was being edited during the test, so recheck after it settles.
- **Screenshots:** `...\qa\search-empty2.png`, `...\qa\categories-desktop.png`

### B12. Mobile home layout jumps when content loads (CLS 0.09) (Low)

- **Page:** home, 390.
- **Steps:** reload `/` at 390.
- **Expected:** CLS close to 0.
- **Actual:** the footer is visible under the short skeleton, then pushed down at 2.7 s. Layout shift 0.09 (the limit is 0.1).
- **Screenshot:** `...\qa\home-mobile.png`

### B13. Missing pages return HTTP 200 and keep the wrong title (Low)

- **Pages:** `/p/no-such-product-xyz`, `/s/no-such-seller`, `/b/nobrand`, `/c/nocat`, `/l/badtoken`.
- **Expected:** HTTP 404 and the title "Page not found · Dukan".
- **Actual:** the 404 design shows, but the status is 200 (soft 404, bad for search engines). Titles are "Dukan" or "A shared list · Dukan". The made-up URL correctly returns 404.
- **Screenshot:** `...\qa\l-badtoken.png`

### B14. Newer products are not translated in fa, ar and ckb (Low)

- **Page:** home and category pages in `fa`.
- **Steps:** switch to فارسی and scroll the home page.
- **Expected:** names translated like the older products ("نوا X12 پرو").
- **Actual:** "Uniqlo Ultra Light Down Jacket, women", "Levi's 501 Original Fit, women", "MacBook Air 13-inch (M4)", "Lenovo IdeaPad Slim 5 14", "AirPods Pro 3" and "Sony WH-1000XM5" stay in English, including the word "women". Spec values such as "Nova N4, 3 nm" also stay in English, and the brand shows as "Nova" next to the Persian "نوا".
- **Screenshots:** `...\qa\home-fa-full.png`, `...\qa\pdp-fa-desktop.png`

### B15. Brand filter hides brands with no way to see them (Low)

- **Page:** `/c/phones`, 1440.
- **Steps:** look at the Brand filter, then sort by price.
- **Expected:** all brands are listed, or there is a "Show all" link.
- **Actual:** only 7 brands are listed (their counts add up to 27 of the 30 items). "Nothing" and "OnePlus" products are in the grid but can only be found by typing in "Search brands".
- **Screenshot:** `...\qa\c-phones-price-asc.png`

### B16. Low-contrast secondary text and red links (Low)

- **Page:** home and most listing pages.
- **Actual:** gray `#6B7280` text on the light background measures 4.3:1 at 11.5–12.5 px ("30 items", "This week's pick"). Red `#E5243B` "View all" links measure 4.2:1 at 14 px. Both are below the 4.5:1 AA minimum.
- **Screenshot:** `...\qa\home-top.png`

### B17. Every guest page logs 401 errors in the console (Low)

- **Page:** all pages, as a guest.
- **Actual:** `GET /api/me 401` and `POST /api/auth/refresh 401` appear as red console errors on every load. That is expected for a guest, but it hides real errors. Checking the session quietly would avoid it.

### B18. Copy and grammar slips (Low)

- Product page: the Used tab shows "Used · none" when nothing is in stock. "No used offers" reads better.
- Cart: "2 items in 1 package, one per seller".
- Screen-reader label: "Not helpful, 1 votes".
- Cart "Remove" and "Save for later" buttons do not name the item ("Remove" ×3 on one page).
- **Screenshot:** `...\qa\pdp-used-silver.png`

### B19. Home error state takes about 20 s to appear (Low)

- **Page:** home while the API was down (17:42).
- **Actual:** the skeleton shows for about 20 s before "The home page did not load / Try again". The error screen itself is well designed, and "Try again" recovered once the API was back.
- **Screenshots:** `...\qa\home-api-down.png`, `...\qa\home-error-state.png`

### B20. Hero button jumps up and down between slides (Low)

- **Page:** home, 1440.
- **Actual:** the headline is 3 lines on some slides and 4 on others, so "Compare offers" moves between y = 481 and y = 505 every few seconds.
- **Screenshots:** `...\qa\home-top.png`, `...\qa\allcats-after-esc.png`

### B21. Seller page: one review in a big empty card (Low)

- **Page:** `/s/techhaus`, 1440.
- **Actual:** the "Store reviews" card stretches to the height of the rating summary and holds one 2-line review, leaving a large blank white area. It says 2,316 ratings but shows 1 review, with no "See all".
- **Screenshot:** `...\qa\s-techhaus-desktop.png`

### B22. Mobile search placeholder is cut off (Low)

- **Page:** mobile search overlay, 390.
- **Actual:** "Search products, brands and s" is cut off next to Cancel.
- **Screenshot:** `...\qa\search-mobile2.png`

### B23. Mobile filter sheet has a scroll area inside a scroll area (Low)

- **Page:** search Filters sheet, 390.
- **Actual:** the Brand list has its own scrollbar inside the scrolling sheet, so flicking easily gets stuck on the inner list.
- **Screenshot:** `...\qa\filters-mobile.png`

### B24. Home category grid leaves gaps at 820 px (Low)

- **Page:** home, 820.
- **Actual:** 8 category tiles in a 5-column grid leave 2 empty cells in the second row.
- **Screenshot:** `...\qa\home-820.png`

## 3. UX suggestions

- **Product page:** keep the chosen storage and colour in the URL (`?storage=256gb&colour=silver`). Today a shared or refreshed link loses the choice.
- **Cart popover and saved-for-later:** show the variant ("256 GB · Graphite"). Lines for the same product from two sellers look identical.
- **Product page, 1024 px:** the price and Add to cart box drop below the fold. Put the buy box in the right column earlier.
- **Mobile product page:** the sticky buy bar plus the dock take about 170 px (20% of the screen) and cover the storage options. Consider merging them or hiding the dock on product pages.
- **Desktop header:** it is not sticky, so search and cart are out of reach on long pages. Consider a compact sticky header.
- **Header cart icon:** clicking it only opens or closes the popover. Many shoppers expect it to open `/cart` (the popover could open on hover only).
- **Wording:** heart icons are labelled "Add to a list" on the product page and "Save to favorites" on cards. Use one term.
- **Footer:** the App Store and Google Play badges look clickable but are not links. Remove them or say "coming soon".
- **Product page reviews:** "2,148 ratings" with 2 reviews shown and no pagination. Add "See all reviews".
- **Search:** the loading skeleton shows filters and a full grid, then switches to the "No results" card. Show a neutral loader instead.
- **Flash deals:** a timer reading "163:42:25" (almost 7 days) is hard to read. Show "6 d 19 h".
- **Mobile home:** much shorter than desktop (no Fashion, Used deals, New arrivals or brand rows). Fine if intended; a "Browse all" link near the end would help.

## 4. Responsive table

✅ = passed, a bug ID = broken, – = not checked.

| Page                           | 1440 | 1024             | 820 | 390      | 360 | 320 | 844×390 |
| ------------------------------ | ---- | ---------------- | --- | -------- | --- | --- | ------- |
| Home                           | B20  | –                | B24 | B12      | ✅  | B3  | –       |
| Search / results               | ✅   | –                | –   | B22, B23 | –   | –   | –       |
| Product page                   | B6   | ✅ (buy box low) | –   | ✅       | –   | –   | ✅      |
| Cart                           | B8   | –                | –   | B1       | –   | –   | –       |
| `/categories`                  | B4   | –                | –   | –        | –   | –   | –       |
| `/c/phones`                    | B15  | –                | –   | –        | –   | –   | –       |
| `/b/nova`                      | ✅   | –                | –   | –        | –   | –   | –       |
| `/s/techhaus`                  | B21  | –                | –   | –        | –   | –   | –       |
| Sign in / Forgot password      | B5   | –                | –   | –        | –   | –   | –       |
| About / Help / Terms / Privacy | ✅   | –                | –   | –        | –   | –   | –       |
| 404                            | B13  | –                | –   | –        | –   | –   | –       |

There was no sideways scroll at 1440, 820, 390 or 320 on home; `scrollWidth` was always at or below `innerWidth`.

## 5. Speed

Measured with Navigation Timing, Paint and PerformanceObserver (LCP, layout shift) in a fresh tab. This is a dev server: bundles are not minified, so the decoded page weight is about 11–13 MB, mostly dev JavaScript. Production will be much faster. Compare pages against each other.

| Page             | Width | TTFB     | FCP      | LCP                   | CLS   | Weight (decoded) | Requests | Verdict                                                          |
| ---------------- | ----- | -------- | -------- | --------------------- | ----- | ---------------- | -------- | ---------------------------------------------------------------- |
| Home             | 1440  | 274 ms   | 428 ms   | 2,828 ms              | 0     | 11.1 MB          | 49       | Over 2.5 s; `/api/home` takes 1.7 s                              |
| Home             | 390   | 265 ms   | 368 ms   | 2,720 ms              | 0.09  | 11.2 MB          | 51       | Over 2.5 s; CLS borderline (B12)                                 |
| Product page     | 1440  | 266 ms   | 404 ms   | 2,556 ms (cold 4,648) | 0     | 12.9 MB          | 50       | Slow; 666 KB PNG (B6)                                            |
| Product page     | 390   | 569 ms   | n/a*     | n/a*                  | 0     | –                | 51       | 4 API calls of 1.1–1.8 s (product, reviews, price history, cart) |
| Search `?q=nova` | 1440  | 264 ms   | 428 ms   | 728 ms                | 0.012 | 11.6 MB          | 47       | OK; search API 1.1–2.7 s                                         |
| `/c/phones`      | 1440  | 307 ms   | 484 ms   | 484 ms                | 0.015 | 11.7 MB          | 50       | OK                                                               |
| Cart             | 1440  | 501 ms   | 648 ms   | 3,380 ms              | 0     | 12.4 MB          | 45       | Slow; `/api/cart/preview` takes 2.2 s                            |
| `/s/techhaus`    | 1440  | 365 ms   | 508 ms   | 3,576 ms              | 0     | 11.7 MB          | 47       | Slow; `/api/stores/techhaus` takes 1.4 s                         |
| `/categories`    | 1440  | 1,426 ms | 3,968 ms | 3,968 ms              | 0     | –                | 45       | Slowest first paint (first-visit compile likely)                 |

\* The browser did not report paint timings for a same-tab reload.

**Slow APIs (over 1 s, seen repeatedly):**

- `/api/cart/preview`: 1.0–2.2 s on every page, even for a guest.
- `/api/home`: 1.6–2.1 s.
- `/api/products/<slug>`: 1.2–1.5 s.
- `/api/reviews?product=`: 1.8 s.
- `/api/products/<slug>/price-history`: 1.7 s.
- `/api/stores/techhaus`: 1.4 s.
- `/api/products?q=`: 1.1–2.7 s.

**How fast clicks respond:**

- All categories menu opens in 106 ms ✅.
- Condition filter updates the URL in 22 ms ✅.
- Sort chip reacts at once and marks the list as loading; new results arrive in 1.05 s (acceptable).
- Cart quantity changes in 60 ms, but totals take 2.1 s (B8).
- Add to cart updates the badge almost at once ✅. On mobile, the "Added" sheet opens a few seconds late.
- Product card to product page: 1.4–2.3 s before anything happens (B7).
- Search suggestions appear while typing with no visible delay ✅.

## 6. Looks good

- **Header and menu:** hover states turn red, the mega menu opens fast, Escape closes it and focus returns to the button. Tab order is logical with a visible focus ring.
- **Search:** suggestions group products, categories, brands and sellers, with keyboard hints. Enter opens results. The no-results page is helpful.
- **Filters and sort:** condition, colour, sort and pagination all update the URL. Active-filter chips with "Clear all" on mobile.
- **Product page:** New/Used toggle, sold-out storage and colours marked, condition note and seller photos badge, other offers with one-click add, zoom, price history chart, reviews and Q&A.
- **Guest cart:** works without login, groups packages per seller with free-shipping badges, Save for later and Move to cart. Checkout sends you to sign-in and keeps the `next=` return link.
- **Wrong sign-in:** shows "The email or password is wrong." Show-password toggle and password strength meter work.
- **Static pages:** 404 page and the home error state are well designed. About, Help (anchors work), Terms and Privacy are clean.
- **Right-to-left:** layout mirrors properly in fa, ar and ckb. Arrows flip and Persian/Arabic digits are used. Kurdish category page and Arabic mobile home look right.
- **Reduced motion:** the hero carousel stops rotating.
- **Mobile:** the dock and icon buttons are 44 px.

## 7. Not tested

- **No login:** `/account` and its sub-pages (profile, addresses, orders, order detail, wallet, lists, recent, notifications, questions, reviews, requests, sell); all `/seller/*` pages; all `/admin/*` pages; `/checkout/address`, `/review`, `/payment`, `/result`; `/invoice/<number>`. I only confirmed each one redirects a guest to sign-in.
- **Journeys:** checkout to result, wallet $498.50 to $248.50, order SA-10482, saving and sharing a list (no real `/l/<token>`), seller adding an offer, admin approving a product. All need a login.
- **Skipped because they send real messages or create real data:** creating an account, "Send code" on Forgot password, "Email me a sign-in code", Google and Telegram sign-in.
- **Not done in this pass:** zoom to 200%; every width stop for every page (see the table); a full Persian pass of the static pages; and keyboard testing inside the product gallery and the filter sheet.

## 8. Questions

1. The hero says "Same phone. Four sellers." but late in the session it showed only one price tag ($899 New), and the "Used, checked" card lost its receipt picture. Should the copy follow the live offer count?
2. The default variant of Nova X12 Pro changed from Graphite to Silver during the session (Graphite TechHaus sold out). Home and listing cards still show the Graphite photo. Is that intended?
3. Nova X12 Pro listings showed "Used from $640 · 4 sellers" and "Used from $655 · 3 sellers" a few minutes apart. Is that the 10-second order simulation?
4. The Share button on the product page showed no visible feedback (no toast or menu). The browser reports `navigator.share`, so a native share dialog may have opened out of view. Please check that there is a "Link copied" fallback.
5. Flash deals end in 163 hours. Is that the intended length?
6. Real brands (Apple, Samsung, Sony, Uniqlo, Nike, Levi's) sit next to made-up ones (Nova, Kite, Orra), and the "Nova" phone photo shows an Apple logo. Is that fine for the portfolio?
7. The API returned 500 for about 30 s at 17:42 and briefly at 17:53. Was that the owner's restart or seed edits?
8. The Next.js dev badge (bottom left) covers part of the mobile dock's "Home" label. This is dev only and will not ship.
