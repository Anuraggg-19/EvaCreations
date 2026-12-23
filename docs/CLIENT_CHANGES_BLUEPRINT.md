# EVA Creations: blueprint for the client's requested changes

**Audience:** an AI coding agent (or developer) who will implement the changes.
**Repo:** `Anuraggg-19/EvaCreations` (Next.js 16, React 19, headless Shopify, deployed on Vercel).
**Status:** plan only. Nothing here is implemented yet.

---

## 0. Read first

### 0.1 Rules for the implementing agent
1. Work on a feature branch. Open a pull request; don't merge it yourself.
2. After each section run `npm run typecheck`, `npm test` and `npm run build`.
3. **Never invent facts about a product** (metal purity, stones, hallmark, weight, warranty, price).
4. The client's pricing sheet contains internal cost, labour and purchase prices. **Never commit it or show any of those figures.** Only selling price, dimensions and weight may be used.
5. Change nothing in the Shopify store without a dry run first and the owner's go-ahead.
6. Don't weaken `src/lib/request-security.ts`, the cookies or the checkout host check.

### 0.2 How the site works today
| Fact | Where |
|---|---|
| Live products, prices and photos come from Shopify (Storefront API) | `src/lib/shopify.ts`, `src/lib/catalogue.ts` |
| Local catalogue (121 products) is the source data and preview fallback | `src/data/catalogue.json` |
| Local product → Shopify product mapping | `src/data/shopify-mapping.json` |
| In Shopify mode, `material` and `dimensions` are always `null`; only the plain description shows. Today it renders as run-together text, e.g. `PendantDimensions: 27 × 15MMPendant: …` | `normaliseProduct()` |
| `getProduct()` returns the product from the collection list first, so new per-product fields must be fetched by handle | `src/lib/catalogue.ts` |
| The `shopify:sync` scripts listed in `package.json` don't exist in the repo | `package.json` |

### 0.3 Answers needed from the client
Build everything that doesn't depend on these. Use the default where one is given.

| # | Question | Default |
|---|---|---|
| Q1 | Split each pendant + earrings design into two products? | Yes |
| Q2 | **Which chain(s) can be bought with a pendant: price, length, style, photo, stock?** | **No default. The chain option can't ship without this** |
| Q3 | Is a discount given when bought together? | No: price is the sum |
| Q4 | Metal purity (e.g. 925) and hallmarking | Say "Silver" only |
| Q5 | Are toe rings and anklets sold singly or as a pair? | Don't state either |
| Q6 | Model photos: real shoot, or something else? | Real photos supplied by the client |
| Q7 | Does "near the categories" (font size) mean the menu links, the category card names, or both? | Both |
| Q8 | Should Sweetheart Duet and Blossom Chimes pendants (they include a chain) sit in Pendant Necklaces? | Yes |

---

## 1. Bigger "EVA CREATIONS" logo (+22%)

The header logo is text, rendered by `src/components/wordmark.tsx` and styled in `src/app/globals.css`. Some rules are overridden later in the file, so edit the rule that wins.

| Selector | Screen | Now | New |
|---|---|---|---|
| `.wordmark>span` ("EVA") | desktop | 49px | 60px |
| same, inside `@media(max-width:800px)` | tablet | 40px | 49px |
| same, inside `@media(max-width:640px)` | phone | 34px | 41px |
| `.header-main>.wordmark>small` ("CREATIONS") | desktop and tablet | 9px | 11px |
| same, inside `@media(max-width:640px)` | phone | 6px | 7.5px |

Leave the footer logo unchanged. **Accept when:** at 1440, 800, 390 and 360 px wide the logo is about 22% larger, the header has no overlap or horizontal scroll, and the search and icons stay aligned.

---

## 2. Separate pendants and earrings, and "buy together"

### 2.1 Split the combined products
18 products currently hold two pieces (`catalogueOptions.length === 2`, design IDs JWL-007 to 013, 015 to 017, 019 to 026).

For each:
1. **Titles:** `<Name> Pendant` and `<Name> Earrings` (use `<Name> Pendant Necklace` where the option is "Pendant + chain").
2. **`catalogue.json`:** the first piece keeps the existing `id` and `handle` (old links and wishlists keep working). The second piece gets a new UUID. Each has one price, its own dimensions and weight, **one** category, and a shared `designGroupId`. Remove `catalogueOptions`. Update each category's `productIds`.
3. **Photos:** open every image and assign it to the piece it shows. A photo showing both may go on both, but not as the main image if a single-piece photo exists. Produce a list of photo assignments for the client to approve.
4. **Shopify:** keep the existing product for the first piece (rename it, remove the other variant, move collections). Create a new product for the second piece with the same price as its old variant, images, SKU (`JWL-007-P` / `JWL-007-E`), stock setting and status. Publish it to the Headless channel. Write a script for this (Admin API, `--dry-run` by default, safe to run twice). The Admin token stays on the developer's machine only.
5. **`shopify-mapping.json`:** add the new local IDs.
6. **Tests:** `tests/catalogue-data.test.ts` expects 121 products. It becomes 139 (121 + 18). The unpriced count stays 16. `designGroupId` is now shared by two products.

Result: the Pendants collection shows only pendants and Earrings only earrings.

### 2.2 Link related pieces
Create product metafields, with **Storefront access enabled** in their definitions:

| Metafield | Type | Set on |
|---|---|---|
| `custom.matching_piece` | product reference | both halves of each split pair |
| `custom.chain_options` | list of product references | pendants sold without a chain |

Mirror these in `catalogue.json` (`matchingProductId`, `chainProductIds`) for preview mode. Add the fields to `Product` in `src/lib/types.ts`. Fetch them in `productByHandle()` only, not in the collection queries, and make the product page use that result.

### 2.3 "Complete the look" box on the product page
Place it directly below **Add to bag / Buy now** in `src/components/product-details.tsx`.

```
COMPLETE THE LOOK
[✓] This pendant                      ₹1,731
[ ] Matching earrings   [thumb] View  ₹1,731
[ ] Add a chain         [thumb]  ▾    ₹ ___
    A chain is needed to wear this pendant. It is not included.
Total                                 ₹ ___
[ Add selected to bag ]
```

Rules:
- On a pendant: offer matching earrings and chain. On earrings: offer the matching pendant, and the chain only if that pendant is ticked.
- Extras start **unticked**. Never add something the shopper didn't choose.
- Show the chain warning for every pendant without a chain, near the main button too. If no chain data exists (Q2), show only "Chain not included" and no chain row.
- Sold-out or unpublished extras are disabled or hidden.
- Pendant necklaces and mangalsutras that include a chain: no chain row. Show "Chain included".

### 2.4 Cart
`/api/cart` currently adds one `merchandiseId`. Extend `add` to also accept `lines: [{merchandiseId, quantity}]` (1 to 3 entries). Validate every entry with the existing variant-ID pattern and 1–99 quantity rule, keep the origin check and rate limit, and pass all lines to `cartCreate` / `cartLinesAdd` in one call. Keep the old request shape working. Each piece stays a separate cart line, so it can be removed on its own. If Q3 is a discount, create it as a Shopify automatic discount; never calculate it only on the website.

Add tests to `tests/api-routes.test.ts`: several valid lines; more than 3; one bad ID; empty list.

**Accept when:** pendant only, pendant + earrings, pendant + chain and all three each produce the right cart lines and checkout total.

---

## 3. Product descriptions and dropdown sections

### 3.1 Page layout
Replace the current description paragraph and "Product details" block with four accordions (`<details>`), in this order:

1. **Description** (open by default)
2. **Specifications**
3. **Dimensions**
4. **Product care**

Place them below the purchase area. Hide any section or row that has no confirmed data.

### 3.2 Generating descriptions
The agent must write each description **after looking at that product's photos**, together with its name and category.

For every product:
1. Open all its images in `public/catalogue/` (paths are in `catalogue.json`).
2. Note only what is visible: shape, motif, pattern, colour, finish, structure.
3. Use the name and category to set the tone.
4. Write 2 to 3 sentences (35–60 words) in plain, warm English.

Do **not** claim: purity, gemstone or pearl types (say "green accent", not "emerald"), plating, hallmark, "hypoallergenic", "waterproof", "handmade", or warranty. No two descriptions may share their opening sentence. If the photo is unclear or doesn't match the name, don't guess: flag it.

Save results to `src/data/product-content.json`, keyed by local product ID:

```json
{ "<id>": { "description": "…", "observed": ["crescent shape", "green accent"], "photosViewed": 3, "needsReview": false } }
```

Also produce `docs/PRODUCT_DESCRIPTIONS_REVIEW.md` (thumbnail, name, description, flags). **The client approves before anything is published.**

### 3.3 Specifications and dimensions

| Row | Source |
|---|---|
| Type, category | `productType`, category |
| Metal | "Silver" (purity only if Q4 is answered) |
| Approximate weight (g) | `catalogueOptions[].weight` or `provenance.weight` |
| Chain | "Included" or "Not included" |
| Fit | "Adjustable" where the sheet says ADJUSTABLE |
| Dimensions | `dimensions`, written as `27 × 15 mm` |
| Chain length | from the sheet's mangalsutra/necklace entries, e.g. "Chain: 17–18 in" |
| Anklet length | "10.5 in" where listed |

Some `dimensions` strings mix pendant size and chain length: split them into two rows. Flag any value that isn't clearly readable. Omit missing values.

### 3.4 Product care (by category)
Store in `src/data/care.json`. The client approves the wording.

**All pieces:** Keep away from perfume, lotion, sweat, chlorine and household cleaners. Put jewellery on last and take it off first. Wipe with a soft dry cloth after wearing. Store dry, in an airtight pouch, one piece per pouch. Silver darkens naturally over time; polish gently with a silver cloth. Avoid ultrasonic cleaners and soaking on pieces with stones or colour.

| Category | Extra line |
|---|---|
| Earrings | Wipe posts and backs after each wear; check backs are secure. |
| Pendants, pendant necklaces | Fasten the clasp and lay flat to avoid tangles. |
| Mangalsutra | Wipe off sindoor, turmeric and oil; don't pull or twist the beads; have the stringing checked periodically. |
| Rings | Remove before washing, cooking or lifting; don't force adjustable bands open repeatedly. |
| Toe rings | Rinse off dirt with a damp cloth and dry fully; adjust gently. |
| Anklets | Remove before swimming or walking in rain or dust; check the clasp weekly. |
| Jewellery sets | Store each piece separately. |

### 3.5 Where the content lives
Shopify should be the source, so the owner can edit it:
- `description` → the product's Shopify description (as HTML paragraphs)
- specifications and dimensions → metafields `custom.metal`, `custom.weight_g`, `custom.dimensions`, `custom.chain_length`, `custom.fit` (Storefront access on)
- care → `src/data/care.json` on the website, chosen by category

Push approved content with a dry-run-first script (or a Shopify CSV import). Render text as plain text or sanitised HTML; never inject raw HTML. Keep the JSON-LD description and search working.

---

## 4. Model-photo banners on the landing page

### 4.1 Research, and its limits
- The homepages of GIVA, Palmonas, CaratLane and BlueStone **could not be opened** while writing this, so nothing below claims to copy their layouts. Review them on desktop and phone before building, and adjust if useful.
- CaratLane's own design article describes simplified, visual category navigation with refined homepage categories ([source](https://inside.caratlane.com/caratlane-design-for-desire-4a1a50c16133?gi=6384bcf0ffa6)).
- Baymard's [homepage carousel research](https://baymard.com/research-articles/homepage-carousel) (read through search summaries): most visitors don't see all slides; nothing important should exist only in a slide; autoplay should be slow, pause on hover and stop after interaction; static sections often work as well.

### 4.2 Proposed design: 6 model photos in 3 placements

| Order | Section | Images |
|---|---|---|
| 1 | **Hero carousel, 3 slides** (replaces today's 3): Earrings, Mangalsutra, Pendant Necklaces | 3 |
| 2 | Shop by category (existing) | |
| 3 | **Split banner, two static tiles:** "Pendants & Earrings, better together" and "Rings" | 2 |
| 4 | Featured products (existing) | |
| 5 | **Full-width lifestyle banner:** Anklets & Toe Rings | 1 |
| 6 | Editorial, details grid, brand story (existing) | |

Why: three slides keeps the carousel short; the rest are static, so every category promoted stays visible. On phones the split tiles stack.

### 4.3 Image specifications

| Placement | Desktop | Phone |
|---|---|---|
| Hero (photo column) | 1600 × 1120 | 1080 × 1350 |
| Split tile | 1200 × 1500 | same |
| Full-width | 2400 × 900 | 1080 × 1350 |

WebP, under ~300 KB (hero) each, files in `public/banners/`. No text baked into images. Keep faces and jewellery inside the central 70%.

**Photo rules:** the jewellery shown must be the actual EVA piece. Use real photos with the model's permission. Don't use AI-generated or stock images that show a different or altered product. Each banner links to the collection (or product) it shows.

### 4.4 Code
- New `src/data/banners.json`: `{id, placement, image, mobileImage, alt, eyebrow, heading, cta, href, focalPoint}`.
- `src/components/hero.tsx` already supports `mobileImage`. For model photos use `object-fit: cover` (today it is `contain` with padding).
- New `src/components/banner-split.tsx` and `banner-wide.tsx`; wire into `src/app/page.tsx` using `next/image`, with `priority` on the first slide only.
- If an image is missing, keep the current product-photo hero and hide the new sections. Never ship placeholders.

**Accept when:** text stays readable on every banner at 360–1440 px, nothing important is cropped, layout doesn't jump while loading, and every link works.

---

## 5. Larger price text, and larger category text

| Where | Selector | Now (desktop / tablet / phone) | New |
|---|---|---|---|
| Product cards | `.product-caption p` | 10 / 10 / 9px | 15 / 14 / 13px, weight 600 |
| Product page | `.detail-price` | 17 / 14 / 16px | 26 / 22 / 24px |
| Struck-through price | `.detail-price del` | 13px | 18px |
| Search dropdown | `.search-panel small` | 10px | 13px |
| Bag line price | price `<p>` in `cart.tsx` (add class `line-price`) | 11px | 14px |
| Bag subtotal | `.cart-summary strong` | check | 18px |
| Combo box (section 2) | new | | 15px rows, 18px total |
| Component price table, account orders | `.component-table…`, `account.tsx` | check | at least 14px |
| Menu links by the categories | `.desktop-nav` | 10 / 9px | 12 / 11px |
| Category card names | `.category-card h3` | 25 / 25 / 22px | 30 / 27 / 25px |

Verify the computed size in a browser, since later rules override earlier ones. Prices on Shopify's checkout page aren't controlled by this code.

**Accept when:** every price on the site is visibly larger, cards don't break awkwardly at 360 px, and the menu still fits on one line at 801–1100 px (reduce the gap before shrinking the text).

---

## 6. Order of work
1. Section 1 and section 5 (small, no dependencies).
2. Section 2.1 split, then 2.2–2.4. Chain row waits for Q2.
3. Section 3 (after the split, so each piece gets its own description).
4. Section 4 (waits for photos).

## 7. Final checks
- [ ] `npm run typecheck`, `npm test`, `npm run build` pass.
- [ ] Screenshots at 1440, 800, 390 and 360 px of home, a collection, a pendant page, earrings page and the bag.
- [ ] Pendants shows only pendants; Earrings only earrings.
- [ ] Old link `/products/scalloped-moon` still works.
- [ ] A test order with a combo reaches Shopify checkout with the right lines and total.
- [ ] No internal cost data, tokens or unapproved descriptions are published.
- [ ] Update `docs/MANUAL_TEST_CHECKLIST.md` with the new features.
