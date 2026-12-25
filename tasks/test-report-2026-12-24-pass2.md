# Dukan QA test report, 2026-12-24, pass 2 (guest retest)

## Fix status (2026-12-25)

- **Fixed:** N1 (stale suggestions dim while the new ones load and never show "Nothing matches" for other words; the call makes 3 fewer database trips), N2, N3, N4 (seller and admin data waits for the role: no failed calls for a guest), N5, N6, N7, B3, B13 (brand, category and bad share links now 404 too), B18, B21 (a "2,315 more ratings" block fills the card; the tab says Ratings), B22.
- **Left as is:** B14 (Persian product names come from the seed, which the owner is editing), and the search speed beyond the trips removed: the rest is the distance from the dev machine to Atlas.

## 1. Summary

- **Who tested:** QA, guest only (no login credentials were given).
- **Pages tested:** home, mega menu, language menu, search (results, suggestions, filters, "See all"), `/categories` (two departments), `/c/phones`, `/ckb/c/phones`, `/s/techhaus`, product pages (`/p/iphone-16-pro`, `/p/iphone-16-pro-max`, `/p/apple-240w-usb-c-charge-cable-2-m`), cart (popover, mobile "Added" sheet, `/cart`), `/signin` (both tabs), `/forgot-password`, `/about`, `/help`, footer, 404s (made-up URL, missing product, store, brand, category, list). Guest redirects for `/checkout/*`, `/account`, `/account/orders`, `/seller/dashboard`, `/admin`, `/invoice/SA-10482`.
- **Widths:** 1440, 1280, 1024, 820, 768, 600, 430, 390, 360, 320, landscape 844 × 390.
- **Languages:** English in full. Persian: home, product page, cart, `/categories`. Spot checks: Arabic (mobile home) and Kurdish (`/c/phones`).
- **Also checked:** reduced motion, keyboard tab order and focus ring, colour contrast, speed, no sideways scroll on 9 pages × 7 widths.
- **Time spent:** about 20 minutes in the browser (19:33 to 19:53), plus writing the report.
- **Retest of B1–B24:** 14 fixed, 6 partly fixed, 1 still broken, 3 not retested.
- **New bugs:** 0 Critical, 0 High, 2 Medium, 5 Low (7 in total).
- **Screenshots:** `c:\Users\Hp\Desktop\Stock-project\.playwright-mcp\qa2\`

**Things to know**

- **The catalog was being reseeded while I tested.** Within 15 minutes the product total went 188 → 174 → 117 → 193, and products changed from the made-up ones ("Nova X12 Pro") to real ones ("iPhone 16 Pro"). At 19:35 I clicked "Nova X12 Pro" on a home page loaded a minute earlier and got "Page not found", because the slug had changed from `nova-x12-pro` to `iphone-16-pro`. I did not report count mismatches between pages, because the API counts agreed whenever I checked them at the same moment.
- **The shared browser was already signed in as Sara** (another session's cookie), so I tested in isolated guest contexts. At 19:41 something outside my session closed one of my tabs. I opened a fresh guest context and carried on. I did not use Sara's session.
- No 5xx responses were seen this pass. One cold load of `/fa/p/iphone-16-pro` at 19:47 took 4.5 s for the product API. A reload took 1.1 s.
- As asked, I did not report missing or placeholder product photos.

## Retest of B1–B24

| ID  | Title (pass 1)                              | Status                  | Evidence                                                                                                                                                                                                                                                                                                                                    |
| --- | ------------------------------------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1  | Cart totals ignore an unavailable item      | Not retested            | A guest cannot make an item sell out on demand. The cart totals I did see agreed everywhere (popover, sheet, `/cart`: 3 items, $957).                                                                                                                                                                                                       |
| B2  | Double-click Add to cart adds two           | **Fixed**               | Double-click on the charger: badge 0 → 1, "Qty 1", and the button turns to "Added". `cart-popover.png`                                                                                                                                                                                                                                      |
| B3  | Hero overflows its card at 320 px           | **Partly fixed**        | Headline and button now fit inside the card on all 3 slides. But at 320 the "Compare offers" label is 6 px wider than its button (scrollWidth 115 vs 109): the "C" is clipped and the arrow overlaps the text. Fine at 360. `home-320.png`                                                                                                  |
| B4  | `/categories` is a narrow column on desktop | **Fixed**               | Full 1280 layout: department tabs, hero card, "Shop by type" grid, brands and trending rows. `categories-1440.png`, `categories-fashion.png`                                                                                                                                                                                                |
| B5  | Form errors lumped in one box               | **Fixed** (as designed) | On sign-in and create account, wrong fields turn red with `aria-invalid="true"`, and only the wrong ones (a valid email stays grey). The single problems box stays, as the owner chose. `signin-empty.png`, `signup-invalid.png`                                                                                                            |
| B6  | Heavy PNG photos                            | Not retested            | The owner is replacing the photos.                                                                                                                                                                                                                                                                                                          |
| B7  | Product click shows nothing for 1.4–2.3 s   | **Fixed**               | The red bar appears 64 ms after the click, the URL changes at 325 ms and the product heading shows at 1,068 ms (`/c/phones` → iPhone 16 Pro Max).                                                                                                                                                                                           |
| B8  | Cart totals roll through wrong numbers      | **Fixed**               | Totals fade to 40% at 58 ms and "Continue to address" gets `aria-disabled`. After the save (about 570 ms) the total counts up for about 200 ms. Clicking Continue during the save is blocked (but see N2).                                                                                                                                  |
| B9  | Guest redirect slow + hydration error       | **Fixed**               | No hydration error. Redirect to `/signin?next=…` takes 0.6–1.3 s. The protected page's title still shows briefly (see N4 for the 401s).                                                                                                                                                                                                     |
| B10 | Footer links go to `/search`                | **Fixed**               | "All categories" → `/categories`, "Brands" → `/categories#brands`.                                                                                                                                                                                                                                                                          |
| B11 | Catalog totals disagree                     | Not retested            | The catalog was being reseeded during the test (see Things to know). At any one moment, `/api/categories` and `/api/products` totals matched.                                                                                                                                                                                               |
| B12 | Mobile home CLS 0.09                        | **Fixed**               | CLS 0 at 390 (and 0 at 1440).                                                                                                                                                                                                                                                                                                               |
| B13 | Missing pages: wrong title                  | **Partly fixed**        | `/p/no-such…` and `/s/no-such…` now say "Page not found · Dukan" with noindex (also in Persian). Still wrong: `/b/nobrand` and `/c/nocat` say "Dukan" (no noindex in the server HTML), and `/l/badtoken` says "A shared list · Dukan". The brand and category 404 text also reads "the product was removed by its seller". `l-badtoken.png` |
| B14 | Products not translated in fa               | **Partly fixed**        | Names now start with a Persian type word ("گوشی iPhone 16 Pro"). English descriptors remain: "Uniqlo Ultra Light Down Jacket, women", "AirPods 4 with Active Noise Cancellation", "MacBook Air 13-inch (M4)". The seed was changing, so please recheck. `home-fa-1440.png`                                                                  |
| B15 | Brand filter hides brands                   | **Fixed**               | `/search` shows 6 brands and "See all (82)", which opens the full list with "Show fewer". On `/c/phones` all 7 brands are listed (their counts add up to 22 of 22). `search-brands-seeall.png`                                                                                                                                              |
| B16 | Low-contrast gray and red text              | **Fixed**               | Gray is now `#636A77` (about 5.3:1) and the red links `#D41F35` (about 4.9:1).                                                                                                                                                                                                                                                              |
| B17 | 401 errors on every guest page              | **Fixed**               | `GET /api/auth/session` returns 200. The only console errors on public pages are image 404s (photos, excluded). Protected pages still log 401s, see N4.                                                                                                                                                                                     |
| B18 | Copy slips                                  | **Partly fixed**        | Fixed: "Not helpful, 1 vote", "Used · out of stock", and "Remove" now names the item. Still there: "1 item in 1 package, one per seller" (cart subtitle), and "Save for later" does not name the item (aria-label).                                                                                                                         |
| B19 | Home error state takes 20 s                 | Not retested            | The API did not go down during this pass.                                                                                                                                                                                                                                                                                                   |
| B20 | Hero button jumps between slides            | **Fixed**               | "Compare offers" stayed at y = 482 for 14 s across slides with 3- and 4-line headlines.                                                                                                                                                                                                                                                     |
| B21 | Seller page: one review in a big card       | **Partly fixed**        | The card now says "2,315 more buyers rated this store without writing a review". But the card still stretches to the height of the rating summary and is mostly empty white. The tab still says "Reviews 2,316" for 1 written review. `s-techhaus-1440.png`                                                                                 |
| B22 | Mobile search placeholder cut off           | **Still broken**        | The overlay at 390 shows "Search products, brands and seller" clipped with no ellipsis (the inline home field does use "…"). `search-mobile.png`                                                                                                                                                                                            |
| B23 | Scroll area inside the filter sheet         | **Fixed**               | The sheet has a single scroll area (581/1593 px). There is no inner brand scroller now. `filters-mobile.png`                                                                                                                                                                                                                                |
| B24 | Category grid gaps at 820                   | **Fixed**               | 8 tiles in 2 full rows of 4. `home-820.png`                                                                                                                                                                                                                                                                                                 |

## 2. New bugs (most severe first)

### N1. Search suggestions are slow and show the previous search's results (Medium)

- **Page:** header search, 1440, English.
- **Steps:**
  1. Open `/search?q=nova`. The search box is pre-filled with "nova".
  2. Type "iph", then replace the text with "iphone".
  3. Or type "zzqx", wait 0.6 s, then type "galaxy".
- **Expected:** suggestions for the current text appear within about 300 ms, or a loading cue shows while they load.
- **Actual:** `/api/search/suggest` takes 1.0–1.3 s for every query (7 queries timed: iphone 1,157 ms, apple 1,008, sony 1,342, galaxy 1,159, nova 1,105, headphones 1,203). Meanwhile the panel keeps showing the old results with no loading cue. In step 3, iPhone results stayed for 1.3 s while the box said "galaxy". Once the panel said **"Nothing matches 'iphone'"** although there are 5 iPhones; this looks like the stale "novaiph" answer shown under the new text. Retested twice.
- **Screenshot:** `c:\Users\Hp\Desktop\Stock-project\.playwright-mcp\qa2\search-suggest2.png`

### N2. The red loading bar gets stuck when Continue is clicked during a cart save (Medium)

- **Page:** `/cart`, 1440, English.
- **Steps:**
  1. Have an item in the cart and open `/cart`.
  2. Press + on a line, and within about 100 ms click "Continue to address".
- **Expected:** the click is ignored with no bar, or the checkout opens once the save is done.
- **Actual:** the navigation is blocked (correct), but the top loading bar starts and freezes at about 85% width (1,211 px). It stays there for good, so the page looks like it is still loading. Seen twice (screenshot, then measured over 8 s).
- **Screenshot:** `c:\Users\Hp\Desktop\Stock-project\.playwright-mcp\qa2\bug-stuck-loading-bar.png` (also visible at the top of `cart-1440.png`)

### N3. Forgot password does not mark the wrong field (Low)

- **Page:** `/forgot-password`, 1440, English.
- **Steps:** 1. Type `not-an-email`. 2. Press Enter.
- **Expected:** like sign-in: a red border and `aria-invalid="true"`.
- **Actual:** the message "Enter a valid email address." appears, but the field keeps its normal black border and has no `aria-invalid` or `aria-describedby`. This does not match the sign-in form.
- **Screenshot:** `c:\Users\Hp\Desktop\Stock-project\.playwright-mcp\qa2\forgot-invalid.png`

### N4. Protected pages call their APIs before sending a guest away (Low)

- **Page:** `/seller/dashboard`, `/admin`, as a guest.
- **Steps:** open either URL as a guest and watch the console.
- **Expected:** a redirect to sign-in with no failed requests, like the public pages since B17.
- **Actual:** before the redirect, the console logs 401s for `/api/seller/store`, `/api/admin/dashboard`, `/api/admin/users`, `/api/admin/discounts`, `/api/admin/moderation`, `/api/admin/settings` and `/api/auth/refresh` (twice).
- **Screenshot:** none (console only).

### N5. Trailing punctuation jumps to the wrong side in right-to-left card titles (Low)

- **Page:** home and product cards, 1440, Persian.
- **Steps:** open `/fa` and look at the Marshall headphones card.
- **Expected:** "هدفون Marshall Monitor III A.N.C."
- **Actual:** the final period is drawn at the far left: ".Marshall Monitor III A.N.C هدفون". The same kind of thing happens with "Beats Studio Buds +". Latin names inside Persian text need direction isolation (for example `<bdi>` or `unicode-bidi: isolate`).
- **Screenshot:** `c:\Users\Hp\Desktop\Stock-project\.playwright-mcp\qa2\home-fa-cards.png`

### N6. Footer badges stay in English in fa (Low)

- **Page:** footer, Persian (and Arabic).
- **Actual:** "Download on the / App Store", "Get it on / Google Play" and the "Wallet" payment chip are in English. Everything else in the footer is translated.
- **Screenshot:** `c:\Users\Hp\Desktop\Stock-project\.playwright-mcp\qa2\categories-fa-1440.png` (bottom)

### N7. Create account tab keeps the title "Sign in · Dukan" (Low)

- **Page:** `/signin`, Create account tab.
- **Actual:** the heading changes to "Create your account", but the tab title stays "Sign in · Dukan".
- **Screenshot:** `c:\Users\Hp\Desktop\Stock-project\.playwright-mcp\qa2\signup-invalid.png`

## 3. UX suggestions

- **Colour filter (`/c/phones`):** Graphite (`rgb 42,47,58`) and Black (`rgb 36,37,44`) look the same. The names appear only in a hover tooltip, so on touch screens they cannot be told apart. Show the name of the selected colour, or add labels.
- **Product reviews (guest):** clicking "Helpful" jumps straight to the sign-in page with no message. A small "Sign in to vote" prompt would keep the shopper on the page.
- **Product reviews:** "2,148 ratings" but 2 reviews and no "See all reviews". (Carried over from pass 1.)
- **Mobile filter sheet:** Category is the last group on mobile but the first on desktop. Use the same order.
- **Mobile header (guest):** the bell icon goes to sign-in. For a guest, a language button there would be more useful (today the language switch is only in the footer on mobile).
- **Forgot password:** two headings say the same thing ("Reset your password" and "Forgot your password?"). Keep one.
- **`/categories`:** "Shop by type" lists 4 of the 6 Electronics types (no Wearables or Accessories) until "See all". The header says "5 departments", but 6 tabs are shown ("Used deals" is a filter). Consider "5 departments + used deals".
- **Seller page:** the tab label "Reviews 2,316" counts ratings. "Ratings 2,316 · 1 review" would be honest.
- **Keyboard:** there is no "Skip to content" link. The first Tab stop is the logo, then 13 header stops before the hero. Focus rings are visible everywhere.
- **Store stats (`/s/techhaus`):** 2,316 ratings but 1,940 sales. More ratings than sales looks odd (demo data).

## 4. Responsive table

✅ = passed, a bug ID = broken, – = not checked. "No sideways scroll" was measured on every row at 1280, 1024, 768, 600, 430, 360 and 320 (`scrollWidth` was never larger than `clientWidth`).

| Page             | 1440 | 1280 | 1024 | 820 | 768 | 600 | 430 | 390 | 360 | 320 | 844×390 |
| ---------------- | ---- | ---- | ---- | --- | --- | --- | --- | --- | --- | --- | ------- |
| Home             | ✅   | ✅   | ✅   | ✅  | ✅  | ✅  | ✅  | ✅  | ✅  | B3  | –       |
| Search / results | N1   | ✅   | ✅   | –   | ✅  | ✅  | ✅  | B22 | ✅  | ✅  | –       |
| Product page     | ✅   | ✅   | ✅   | –   | ✅  | ✅  | ✅  | ✅  | ✅  | ✅  | ✅      |
| Cart             | N2   | ✅   | ✅   | –   | ✅  | ✅  | ✅  | ✅  | ✅  | ✅  | –       |
| `/categories`    | ✅   | ✅   | ✅   | –   | ✅  | ✅  | ✅  | –   | ✅  | ✅  | –       |
| `/c/phones`      | ✅   | ✅   | ✅   | –   | ✅  | ✅  | ✅  | –   | ✅  | ✅  | –       |
| `/s/techhaus`    | B21  | ✅   | ✅   | –   | ✅  | ✅  | ✅  | –   | ✅  | ✅  | –       |
| Sign in / Forgot | N3   | ✅   | ✅   | –   | ✅  | ✅  | ✅  | –   | ✅  | ✅  | –       |
| About / Help     | ✅   | ✅   | ✅   | –   | ✅  | ✅  | ✅  | –   | ✅  | ✅  | –       |
| 404 pages        | B13  | –    | –    | –   | –   | –   | –   | –   | –   | –   | –       |

## 4b. Speed table

Fresh load in a guest tab, Navigation Timing + Paint + PerformanceObserver. Dev server: page weight is mostly unminified dev JavaScript, so compare pages with each other and with pass 1.

| Page             | Width | TTFB   | FCP    | LCP      | CLS   | Weight  | Requests | Pass 1 LCP | Verdict                                                  |
| ---------------- | ----- | ------ | ------ | -------- | ----- | ------- | -------- | ---------- | -------------------------------------------------------- |
| Home             | 1440  | 230 ms | 352 ms | 1,788 ms | 0     | 10.7 MB | 53       | 2,828 ms   | Good; `/api/home` 594–891 ms (was 1.7 s)                 |
| Home             | 390   | 266 ms | 356 ms | 1,576 ms | 0     | cached  | 55       | 2,720 ms   | Good; CLS fixed                                          |
| Product page     | 1440  | 248 ms | 324 ms | 1,424 ms | 0     | 12.1 MB | 53       | 2,556 ms   | Good; product 556 ms, reviews 627, Q&A 817, history 501  |
| Search `?q=nova` | 1440  | 292 ms | 428 ms | 1,960 ms | 0.009 | 11.4 MB | 51       | 728 ms     | OK; `/api/brands` took 1.5 s on this load (323 ms alone) |
| `/c/phones`      | 1440  | 276 ms | 404 ms | 2,156 ms | 0.01  | 11.5 MB | 54       | 484 ms     | OK, under 2.5 s; slower than pass 1                      |
| Cart             | 1440  | 300 ms | 412 ms | 1,476 ms | 0.016 | 11.6 MB | 47       | 3,380 ms   | Good; cart preview 182–674 ms (was 2.2 s)                |
| `/s/techhaus`    | 1440  | 329 ms | 464 ms | 464 ms   | 0     | 11.6 MB | 51       | 3,576 ms   | Good                                                     |
| `/categories`    | 1440  | 575 ms | 668 ms | 1,300 ms | 0     | 10.8 MB | 50       | 3,968 ms   | Good                                                     |

All LCPs are under 2.5 s and all CLS under 0.1. LCP went up on `/c/phones` and search compared with pass 1, but both stay under 2.5 s; the real product photos and new seed came in at the same time, so I cannot say which caused it.

**Slow API calls (over 1 s):**

- `/api/search/suggest`: 1.0–1.3 s on every query (N1).
- `/api/brands`: 1.5 s once while the page was loading (323–363 ms when called alone).
- `/fa/p/iphone-16-pro` cold load at 19:47: `/api/products/iphone-16-pro` 4.5 s and `/api/cart/preview` 4.4 s. On reload: 1.1 s and 0.8 s, with `/api/questions` at 1.95 s. Reviews, questions and price history only start after the product call ends (a waterfall of about 2 s).

**How fast clicks respond:**

- Product card: bar at 64 ms, URL at 325 ms, page at 1.07 s ✅
- Mega menu opens at once and Escape returns focus ✅
- Cart +/−: fade at 58 ms, saved at about 570 ms ✅
- Add to cart (desktop): badge and popover at once ✅. On mobile the "Added" sheet opens at 709 ms ✅
- Search suggestions: 1.0–1.3 s with no cue ❌ (N1)

## 5. Looks good

- **New loading bar:** red, appears within 64 ms of a link click and finishes when the page arrives. It does not start for same-page links (logo on home, `#store-reviews`). The only fault is N2.
- **Guest console:** clean on public pages (no 401s).
- **Cards:** equal heights in every row, 2-line titles hold up ("AirPods 4 with Active Noise Cancellation", "Apple 240W USB-C Charge Cable (2 m)"). Price, compare-at price, seller count and "Used from" pill are aligned. Grey picture box is consistent. The red border on hover is smooth. Store cards show stock ("4 left", "60 in stock") instead of the seller count.
- **Sign in:** only the wrong fields turn red, the wrong-password message is clear, the strength meter works.
- **Cart:** fade and lock while saving, free-shipping nudge ("Add $21 for free shipping"), Remove names the item, the empty-name image link is the only unlabelled item (see below).
- **Right-to-left:** fa, ar and ckb mirror correctly. Arrows flip, digits are localised, and the department tabs, breadcrumbs and steppers run right to left.
- **Reduced motion:** the hero stops rotating.
- **No sideways scroll** on 9 pages at 7 widths. Landscape product page is fine.
- **Static pages:** About and Help are clean. Footer links are correct.

## 6. Not tested

- **No login:** everything inside `/account/*`, `/seller/*`, `/admin/*`, `/checkout/address|review|payment|result` and `/invoice/<number>`. I only confirmed the guest redirect to `/signin?next=…`.
- **Journeys that need a login:** checkout to result, wallet $498.50 → $248.50, order SA-10482, save and share a list, seller adds an offer, admin approves a product.
- **Skipped because they send real messages or create real data:** creating an account, "Send code", "Email me a sign-in code", Google and Telegram sign-in.
- **B1, B19** (could not create the situation), **B6** (photos, the owner's).
- **Not done this pass:** zoom to 200%; a full Persian pass of the static pages and `/s/techhaus`; the 820 and 360 widths with screenshots for every page (overflow was measured, layout only spot-checked); dark mode (the site has no theme switch).

## 7. Questions

1. **Old product links now 404.** `/p/nova-x12-pro` returned "Page not found" after the reseed. If slugs change for good, should old slugs redirect? Shared lists and "Recently viewed" may hold old links.
2. **Stale tab title.** Once, `/p/iphone-16-pro` showed the title "Nova X12 Pro · Dukan" above the heading "iPhone 16 Pro" for several minutes after the rename, while a fresh fetch gave the right title. Is product metadata cached? Please check after the seed settles.
3. **One unnamed link in the cart.** The product picture link on each cart line has no name (its image `alt` is empty). The title link next to it is fine. Is the picture link meant to be hidden from screen readers?
4. **Overlays leave a 15 px strip.** The mobile search overlay and the "Added" sheet are 375 px wide on a 390 px viewport once the page scrollbar is hidden, so a strip of the page shows on the right. This only happens with desktop scrollbars (phones use overlay scrollbars). Is it worth fixing?
5. **Fashion row on home has only 2 products** in the "Women" tab after the reseed, leaving a mostly empty row. Is that temporary seed data?
6. **The hero still says "Four sellers"**, with the count written into the copy. Should it follow the live offer count?
