# Phase 7: Reviews, questions, lists and recent visits

Status: In progress

**Main task:** buyers can review what they received, ask and answer questions, save products to lists and see what they viewed recently.

**Done when:** Sara reviews a delivered item from SA-10482 with a photo, asks a question that TechHaus answers, saves the Nova X12 Pro to a "Gift ideas" list and shares it, and sees it under Recently viewed.

PRD: Engagement features (Reviews, Questions and answers, Favorite lists, Latest visits). Frames: product page reviews and questions, A v2 · Favorite lists, Recently viewed, My reviews, My questions; M-Lists, M-Recent, M-Reviews, M-Questions; the Seller storefront Reviews tab.

---

### 7.1 Server · Reviews

Status: Done

- Output: review model and `/api/reviews`: only verified buyers, once per delivered order line; 1 to 5 stars, title, text, pros, cons, up to 5 photos, recommend; the variant, store and condition stored; summary (average, count, star bars, recommend share); sort and filter.
- Check: tests for the buyer rule, the one-per-line rule and the summary.
- Built: a review belongs to one order line, a package and the offer in it. The product and the store keep running star counts and "would recommend" counts, which the seed sets to match the frames (Nova 4.7 from 2,148 with 89% recommending; TechHaus 84/11/3/1/1%). Each review updates them (owner, 23 Dec 2026). Writing, editing and deleting your own review, and the "to review" list, come with 7.13.

### 7.2 Server · Votes and reports

Status: Done

- Output: like and dislike on reviews, questions and answers (one vote per user, changeable); reports on reviews and questions; a hidden flag.
- Check: tests for changing a vote and for hidden items leaving lists.
- Built: `PUT /api/{reviews|questions|questions/answers}/:id/vote` with like, dislike or none, and `POST /api/{reviews|questions}/:id/report`. Hiding is a `hidden` field that Super-admins set in phase 9; hiding there must also take the review out of the totals (`tally(review, -1)`).

### 7.3 Server · Questions and answers

Status: Done

- Output: `/api/questions`: ask, answer (with a Seller or Store badge), reply one level deep, sort answers by most helpful; the asker is told of new answers and the product's sellers of new questions.
- Check: tests for the one-level rule and the notifications.
- Built: Seller badge for an owner of a store that sells the product, Store badge for a Super-admin, Verified buyer badge for someone who received it. New notification kinds `question_asked` and `question_answered` (category Reviews and questions), worded in all four languages on the client.

### 7.4 Server · Favorite lists

Status: Done

- Output: `/api/lists`: a default Favorites list and named lists; add and remove; price and stock change since an item was added; rename, delete and a private share link.
- Check: tests for the change since added and the share link.
- Built: lists hold products; the change is against the best offer when added (`priceChangeCents`, `backInStock`). The share link is `GET /api/lists/shared/:token`, without sign-in.

### 7.5 Server · Recent visits

Status: Done

- Output: product views by signed-in users stored with a 30-day TTL index, at most 50 per user, one per product; `/api/visits` to list, clear one or clear all.
- Check: tests for the cap and the de-duplication.
- Built: `GET /api/products/:slug` records the view when signed in.

### 7.6 Server · Store reviews

Status: Done

- Output: `GET /api/stores/:slug/reviews` with the store's rating breakdown, happy-buyer share and cancel rate.
- Check: tests with TechHaus.
- Built: happy buyers is the share who would recommend the store. The cancel rate is a seeded figure for now (TechHaus 0.4%), like `soldCount`, until stores keep order totals.

### 7.7 Client · Reviews on the product page

Status: Done

- Output: summary, list with sort and filters, helpful votes with rolling counts, report; desktop and mobile.
- Check: matches the reviews sections of the product page frames.
- Built: summary card with rolling bars, chips All / 5 stars / Used / With photos (the server gained a `condition` filter for Used), a sort menu, Show more, votes that change at once and roll, Report. Section links show the review count. The seed adds the frames' two Nova X12 Pro reviews and two questions, by four new demo buyers (Omar Rahimi, Lena Mansour, Ali Hassan, Daniel Petros) with delivered past orders SA-10301 and SA-10302; the seeded totals already count them, and the nightly reset rebuilds them (owner, 23 Dec 2026).

### 7.8 Client · Write a review

Status: Done

- Output: the review form, opened from the product page and from a delivered order, with photo upload.
- Check: matches A v2 · My reviews (rate and post) and M-Reviews.
- Built: a modal on desktop and a bottom sheet on mobile (owner, 23 Dec 2026), with the My reviews fields; an empty title takes the star word ("Very good"). The server gained `GET /api/reviews/to-review` (delivered lines without a review, also for 7.13) and order items now carry their offer id, so a delivered order line shows Write a review.

### 7.9 Client · Questions on the product page

Status: Done

- Output: questions list, Ask, answer, reply and votes; desktop and mobile.
- Check: matches the questions sections of the product page frames.
- Built: the top answer shows, All N answers opens the rest; Answer and Reply open an inline box; replies sit one level under their answer.

### 7.10 Client · Save to a list

Status: Done

- Output: the heart saves to Favorites with a pop; Add to list opens a picker with checkboxes and New list (popover on desktop, sheet on mobile).
- Check: matches the UI kit heart states and the mobile Save-to-a-list sheet.
- Built: card hearts toggle Favorites with a pop and a toast; on the product page the gallery heart, Add to a list and the mobile header heart open the picker, as in the frames (owner, 23 Dec 2026). Visitors go to Sign in and come back.

### 7.11 Client · Favorite lists pages

Status: Done

- Output: `/account/lists` with list chips over a four-column grid; the page a shared link opens, built from the Favorite lists pattern.
- Check: matches A v2 · Favorite lists and M-Lists.
- Built: list chips (with New list), the open list with Share (private link and Copy), Rename and Delete (not Favorites), and cards with price-down, price-up, back-in-stock and few-left pills; the shared page is `/l/[token]`, read-only, no sign-in. Add to cart on a card needed the offer id, so product cards now carry `offer.id` (server).

### 7.12 Client · Recently viewed

Status: Done

- Output: guest visits in local storage; Recently viewed strips on Home and the product page; `/account/recent` with clear one and clear all.
- Check: matches A v2 · Recently viewed and M-Recent.
- Built: a guest's views stay in local storage and go to `POST /api/visits` on the first load after sign-in; `GET /api/products?slug=` gives a guest's cards. Home shows the strip on desktop only (M-Home has none); the product page shows it on both, without the open product.

### 7.13 Client · My reviews and My questions

Status: Done

- Output: `/account/reviews` and `/account/questions`.
- Check: matches their desktop and mobile frames.
- Built: To review opens the review form as a modal on desktop and a sheet on mobile (owner, 23 Dec), not inline as in the frames; Published adds Edit (same form) and Delete with a confirm (server `GET /api/reviews/mine`, `PUT` and `DELETE /api/reviews/:id`). My questions uses `GET /api/questions/mine?tab=asked|answered`.

### 7.14 Client · Storefront reviews

Status: Done

- Output: the Reviews tab on `/s/[seller]`.
- Check: matches the Seller storefront Reviews tab on desktop and mobile.
- Built: the rating breakdown with happy buyers and cancelled orders beside the reviews of what the store sold; desktop puts it between Products and About with a Reviews link in the store card, mobile is the Reviews tab. More reviews loads the next page in place of the frame's See all link.

### 7.15 Server · Price history

Status: Done

- Output: every change of a product's best new or best used price is stored with its date (offer added, price changed, paused or sold out); the seed adds six months of past prices; `GET /api/products/:slug/price-history` with the lowest, highest and current price of each.
- Check: tests that a changed offer adds a point and that an unchanged best price does not.
- Built: one `PricePoint` per change holds the product's best new and best used price across all its variants (owner, 23 Dec: both lines as on the frames, one history per product). `recordPrices()` runs when checkout takes or releases stock, an order is cancelled and the demo reset undoes orders; the seller panel's offer routes (phase 8) must call it too. The seed and nightly reset write six monthly points falling to today's prices, in the Nova X12 Pro's shape ($999 to $899 new, $780 to $640 used).

### 7.16 Client · Price history on the product page

Status: Done

- Output: the price history section in its place on the product page, on desktop and mobile; a product with a single price shows no chart.
- Check: matches A v2 · Product page and M-Product, in English and Persian (dates and digits too).
- Built: after Specifications, with its link in the desktop section links. A product whose prices never moved shows no section and no link. The time axis runs left to right in every language; Persian months are the Solar Hijri ones.
