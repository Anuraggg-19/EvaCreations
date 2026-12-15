# Moving the EVA Creations storefront to a new Shopify store

**Audience:** the developer or coding agent who will make the changes, plus the store owner for the steps done in Shopify admin.
**Status:** plan only. No code changes have been made yet.
**Repo:** `Anuraggg-19/EvaCreations`, a Next.js 16 headless storefront.

---

## 1. Background: why we're switching stores

| | Old store | New store |
|---|---|---|
| Shopify address | `evacreations-store.myshopify.com` | `NEW_STORE.myshopify.com` (**placeholder: fill in the real address before running anything**) |
| How it was created | Built by the developer as a *client transfer store*, then transferred to the client | Created by the client directly in their own Shopify account |
| Current state | Locked. Every admin page redirects to **"Reactivate your store → Claim your store → Select a plan"**, priced in USD ($39/month for Basic). The client's payment was never attached to this store. | Works normally. Basic plan is in INR, ₹20/month for the first 3 months. |
| Website connection | All of the site's Shopify requests fail because the store isn't active | Not connected yet |

**Decision:** stop using the old store and move everything to the new one.

The old store's products can't be exported because its admin is locked. **That's fine: this repo already holds the full product catalogue** (`src/data/catalogue.json` plus 389 images in `public/catalogue/`). We'll recreate the products in the new store from the repo.

If the client was charged for the old store, they should ask Shopify Support for a refund separately. That doesn't block this work.

---

## 2. How the code currently connects to Shopify

The rest of this document assumes you know these parts:

| Part | Where | Notes |
|---|---|---|
| Mode switch | `COMMERCE_PROVIDER` setting; `isShopify()` in `src/lib/shopify.ts` | With `shopify`, the site reads from Shopify. Otherwise it shows the local catalogue as a read-only preview with no buying. |
| Storefront API requests | `graphql()` in `src/lib/shopify.ts` | `POST https://{SHOPIFY_STORE_DOMAIN}/api/{SHOPIFY_API_VERSION}/graphql.json` using the private token (preferred) or the public token. |
| Store settings checks | `src/lib/commerce-config.ts` | The store address must end in `.myshopify.com`. In Shopify mode `SITE_URL` must be HTTPS. Checkout links are only allowed to go to the store address or hosts listed in `SHOPIFY_CHECKOUT_HOSTS`. |
| Category → collection mapping | `src/data/shopify-mapping.json`, used in `getCatalogue()` (`src/lib/catalogue.ts`) | **The `store` field must exactly match `SHOPIFY_STORE_DOMAIN`, otherwise the whole catalogue fails to load.** Each local category's `slug` maps to a collection handle. All mapped collections are fetched together, so **one missing or unpublished collection breaks every catalogue page.** |
| Local product → Shopify product mapping | `products` in `shopify-mapping.json`, used by `src/lib/shopify-identity.ts` | Currently `{}`. Its format is `{ "<local product id>": { "id": "gid://shopify/Product/…", "handle": "…", "designGroupId": "JWL-…" } }`. It keeps old product links (`/products/catalogue-<uuid>` and the older aliases) redirecting to the new pages, keeps saved wishlists working (`shopifySavedAliases()` in `src/app/layout.tsx`), and lets `merchandising.json` category covers resolve. |
| Cart and checkout | `src/app/api/cart/route.ts`, `src/app/api/checkout/route.ts` | Shopify cart ID stored in the `eva_cart` cookie. Checkout sends the shopper to Shopify's checkout link. |
| Customer accounts (optional) | `src/lib/customer-account.ts`, `src/lib/customer-session.ts`, `src/app/api/account/*` | Shopify Customer Account API sign-in, with sessions stored in Upstash-style Redis. |
| Rate limiting | `limitRequest()` in `src/lib/request-security.ts` | **In Shopify mode, every cart, search and checkout request needs Redis.** Without `TRUSTED_BUYER_IP_HEADER`, all shoppers share one rate-limit allowance. |
| Missing tooling | `package.json` scripts | `shopify:sync`, `test:shopify:check`, `test:shopify` and `test` point to `scripts/` and `tests/` folders and a Playwright config that **don't exist in the repo**. Part of this work is to create them (section 5). |

---

## 3. Product data and how it maps to Shopify

Source: `src/data/catalogue.json`, with 121 products in 8 categories, every product `catalogueStatus: "published"`.

| Fact | Count | How to handle it in Shopify |
|---|---|---|
| Products | 121 | One Shopify product each. **Titles are all unique.** |
| Has a single `price` (INR) and no `catalogueOptions` | 87 | One default variant at that price. |
| Has `catalogueOptions` (individually priced items) | 18 (all with exactly 2 options; 12 with different prices) | One Shopify product with **2 variants**. Option name `Item`, value = option `label` (for example `Pendant`, `Earrings`). Variant price = option `price.amount`. Put the option's `dimensions` and `weight` in the variant's `metafields` or keep them in the description (see below). |
| No price and no options | 16 (13 of them are `availabilityStatus: "sold_out"`) | Create as **DRAFT** so nothing goes on sale at ₹0. Leave a list in the sync report for the client to fill in. |
| `availabilityStatus: "sold_out"` | 13 | Track inventory at 0 and don't sell when out of stock, so the site shows "Sold out". (These 13 are also the products with no price, so they stay drafts until the client says otherwise.) |
| `availabilityStatus: "unconfirmed"` | 108 | **Client decision needed (section 8).** Default: don't track inventory, so the products can be bought. Alternatively, track with a stock number the client provides. |
| In more than one category | 18 | Add the product to every matching collection. |
| `description` | 0 non-empty | Build a simple HTML description from `dimensions`, `productType` and option details, e.g. `<p>Dimensions: 27 × 15MM</p>`. Don't make up marketing text. |
| `dimensions` | 104 have a value | Also save as metafield `custom.dimensions` (single-line text) so it can be shown or edited later. |
| `productType` | Toe ring, Ring, Mangalsutra, Earrings, Pendant, Anklet, Pendant + chain, Thumb toe ring, or empty | Shopify `productType`. |
| `designGroupId` (e.g. `JWL-007`) | 121 unique | Use as the **variant SKU**: `JWL-007` for a single variant, `JWL-007-1`/`JWL-007-2` for options in order. Also save as metafield `custom.design_group_id`. **This is the stable key for matching products if the sync is run again.** |
| `images` | 389 in total, 1 to 16 per product, `.webp` files in `public/catalogue/` | Upload in the same order. The first image is the product's main image. Use each image's `alt` as its alt text. |
| `searchAliases`, `provenance` | | Internal only. Don't import them. Optionally save `searchAliases` as tags. |
| Prices | INR amounts that **already include GST** (e.g. `originalGst: "1730.4"` → price `1731`) | In the new store, turn on **Settings → Taxes and duties → "Include tax in prices"** so checkout doesn't add GST a second time. |

**Shopify product handles:** make them from the title, e.g. `scalloped-moon` (lowercase, words joined by hyphens, `&` → `and`). Titles are unique, so handles will be too. Old `catalogue-<uuid>` links keep working through the `products` mapping.

**Collections:** create 8 **manual** collections. Their handles must match the categories in `catalogue.json` exactly:

| Category slug | Collection title | Handle |
|---|---|---|
| earrings | Earrings | `earrings` |
| pendants | Pendants | `pendants` |
| pendant-necklaces | Pendant Necklaces | `pendant-necklaces` |
| rings | Rings | `rings` |
| toe-rings | Toe Rings | `toe-rings` |
| anklets | Anklets | `anklets` |
| mangalsutra | Mangalsutra | `mangalsutra` |
| jewellery-sets | Jewellery Sets | `jewellery-sets` |

Add products to each collection based on their `categoryIds`, in the order of that category's `productIds` in `catalogue.json` (set the collection's sort order to Manual).

---

## 4. Steps in Shopify admin (owner or staff, no code)

Do these in the **new store** before running any code:

1. **Plan:** the owner selects Basic (INR), using an Indian card or UPI with recurring payments / e-mandate allowed.
2. **Store details:** Settings → General: store name "EVA Creations", currency **INR**, India address. Note the `.myshopify.com` address under Settings → Domains.
3. **Taxes:** Settings → Taxes and duties → India → turn on **"Include tax in prices"**.
4. **Staff:** Settings → Users → add the developer as staff. Don't share the owner's login.
5. **Headless sales channel:** install the **Headless** app from the Shopify App Store, create a storefront and open its **Storefront API** settings:
   - Copy the **private access token** → `SHOPIFY_STOREFRONT_PRIVATE_TOKEN`. The public token works as `SHOPIFY_STOREFRONT_PUBLIC_TOKEN` but the private one is preferred because all requests come from the server.
   - Permissions needed: read products/listings, read and edit carts (`unauthenticated_read_product_listings`, `unauthenticated_read_product_inventory`, `unauthenticated_write_checkouts`, `unauthenticated_read_checkouts`). Add `unauthenticated_read_customers` only if customer accounts are used.
6. **Admin API access for the sync script** (only used from the command line, never on the live site): Settings → Apps and sales channels → Develop apps → create app **"EVA catalogue sync"** with these Admin API permissions: `write_products`, `read_products`, `write_inventory`, `read_inventory`, `write_publications`, `read_publications`, `write_files`, `read_files`, `read_locations`. Install it and copy the Admin API token → `SHOPIFY_ADMIN_ACCESS_TOKEN` (**only on the developer's computer, never in the hosting settings, never committed**).
7. Payments and shipping: set up Shopify Payments or another payment provider, plus shipping rates for India. Checkout won't work without these.
8. Policies: Settings → Policies. The site's `/policies/[handle]` page shows these.
9. **After the sync (section 5):** check every product and all 8 collections are **published to the Headless channel**. The script should do this, but check in admin.
10. Customer accounts (optional, can come later): Settings → Customer accounts → choose the new customer accounts. In the Headless storefront's **Customer Account API** settings, set the client type to **Confidential**, and set:
    - Callback URI: `https://<SITE_URL host>/api/account/callback`
    - JavaScript origin: `https://<SITE_URL host>`
    - Logout URI: `https://<SITE_URL host>/account`
    - Copy the client ID and secret into the hosting settings.

---

## 5. Code changes (for the implementing developer or agent)

Work on a feature branch. Keep the existing code style: TypeScript, `server-only` modules, no new runtime dependencies unless needed (`csv-parse`, `jose` and `tsx` are already installed).

### 5.1 Update the store mapping (required)

`src/data/shopify-mapping.json`:

```json
{
  "store": "NEW_STORE.myshopify.com",
  "collections": {
    "earrings": "earrings",
    "rings": "rings",
    "pendants": "pendants",
    "anklets": "anklets",
    "jewellery-sets": "jewellery-sets",
    "pendant-necklaces": "pendant-necklaces",
    "toe-rings": "toe-rings",
    "mangalsutra": "mangalsutra"
  },
  "products": {}
}
```

- `store` must be the new address in lowercase, exactly as it will appear in `SHOPIFY_STORE_DOMAIN`.
- `products` is filled in by the sync script (5.2). Don't edit it by hand.
- Remove every other reference to `evacreations-store.myshopify.com` (search the repo for it).

### 5.2 Create `scripts/sync-shopify.ts` (required): the catalogue upload

`package.json` already defines `"shopify:sync": "node --conditions=react-server --import tsx scripts/sync-shopify.ts"`.

**Inputs (environment variables, read from `.env.local` or the shell):** `SHOPIFY_STORE_DOMAIN`, `SHOPIFY_ADMIN_ACCESS_TOKEN`, `SHOPIFY_API_VERSION` (default `2026-10`, and must pass the same check as `apiVersion()` in `commerce-config.ts`).

**Command-line options:**
- `--dry-run` (the default when no option is given): print the plan (create, update or skip for each product and collection) and change nothing.
- `--apply`: make the changes.
- `--only=JWL-007,JWL-010`: limit to certain designs, for testing.

**Behaviour, all using the Admin GraphQL API (`https://{domain}/admin/api/{version}/graphql.json`, header `X-Shopify-Access-Token`):**

1. **Safety checks:** refuse to run if `SHOPIFY_STORE_DOMAIN` ≠ `shopify-mapping.json`'s `store`. Query `shop { myshopifyDomain currencyCode }` and refuse if the domain differs or the currency isn't `INR`.
2. **Find the Headless publication:** query `publications` and pick the one for the Headless storefront. If there are several or none, stop and list them, with a `--publication=<gid>` option to pick one.
3. **Collections:** for each of the 8 handles, find it with `collectionByHandle` or create it with `collectionCreate` (manual collection, title from `catalogue.json` categories, `sortOrder: MANUAL`). Publish it to the Headless publication with `publishablePublish`.
4. **Images:** for each local image file, upload it using `stagedUploadsCreate` (resource `IMAGE`, mime type `image/webp`), then POST the file to the staged target. Keep the returned `resourceUrl` for the product media. Cache uploads in a local, git-ignored file `.shopify-sync-cache.json` (key = image file name, which is already a content hash) so running again doesn't upload again.
5. **Products:** match existing products **by SKU / `designGroupId`** (query `productVariants(query:"sku:JWL-007")`), or by the `custom.design_group_id` metafield. Use `productSet` (one call per product, safe to repeat) with:
   - `title`, `handle` (made from the title as in section 3), `productType`, `descriptionHtml` (generated, see section 3), `vendor: "EVA Creations"`, `status` (`ACTIVE`, or `DRAFT` when there's no price).
   - `productOptions`/`variants` as in section 3 (one default variant, or 2 `Item` variants), `price` (string, INR), `sku`, inventory settings (`tracked` true with quantity 0 for `sold_out`; follow the client's decision for `unconfirmed`).
   - `files`/media: the uploaded images in order, with alt text.
   - `metafields`: `custom.design_group_id`, `custom.dimensions` (and per-variant `custom.dimensions`, `custom.weight` for option products).
   - Collections: add with `collectionAddProducts` per category, then `collectionReorderProducts` to match `catalogue.json`.
   - Publish each **active** product to the Headless publication.
6. **Write back** `src/data/shopify-mapping.json` → `products[localProductId] = { id, handle, designGroupId }` for every created or updated product (drafts included). Sort keys so the file changes predictably. Don't change `store` or `collections`.
7. **Final report:** totals (created, updated, unchanged, drafts), the list of draft products with no price, and any failures. Exit with a non-zero code if anything failed.
8. Respect Shopify's rate limits: read `extensions.cost.throttleStatus` and wait when it runs low. Retry on `THROTTLED` and on 429/5xx with increasing delays. Never print tokens.

**Fallback if the Admin API route gets stuck:** add `scripts/export-shopify-csv.ts`, which writes `shopify-products.csv` in Shopify's standard product CSV format, using the same mapping rules. Note that CSV import needs images at **public URLs**, so it can only run after the site is deployed (`https://<SITE_URL host>/catalogue/<file>.webp`). With CSV import, collections, publishing to Headless, and `shopify-mapping.json → products` must be done separately (a small `--map-only` mode in `sync-shopify.ts` that matches by SKU and writes the mapping).

### 5.3 Create `scripts/check-shopify-test.ts` (required): connection check

Defined in `package.json` as `test:shopify:check`. Using the **Storefront** settings only (the same ones the site uses), it checks and prints a pass or fail line for each:

1. `SHOPIFY_STORE_DOMAIN` passes `shopDomain()` and equals the mapping file's `store`.
2. The Storefront token works: `{ shop { name } }` returns data. On failure, print Shopify's actual `errors[].message` and the HTTP status.
3. Each of the 8 mapped collections is visible through the Storefront API and has at least 1 product.
4. Every id in `shopify-mapping.json → products` that points at an active product is visible by handle.
5. A test cart can be created (`cartCreate` with the first available variant) and has a `checkoutUrl` whose host passes `checkoutUrl()` from `commerce-config.ts`. If not, print the host so it can be added to `SHOPIFY_CHECKOUT_HOSTS`.
6. Optional settings are present: `KV_REST_API_URL`/`KV_REST_API_TOKEN`, `TRUSTED_BUYER_IP_HEADER`, `SITE_URL` is HTTPS, and `accountConfigurationIssues()` from `src/lib/account-config.ts`.

### 5.4 Show Shopify's real errors in the server logs (required)

`graphql()` in `src/lib/shopify.ts` currently swallows the error details, which made the original problem impossible to diagnose. Change it to:
- On a failed HTTP response, `console.error('[shopify] HTTP', response.status, <first 500 characters of the response body>)` before throwing the same friendly message.
- On `result.errors`, log `errors.map(e => e.message)` and the operation name (the first word after `query`/`mutation`).
- Never log tokens, cart IDs or buyer IP addresses. The messages shown to shoppers stay as they are.

Do the same in `discovery()`/`tokenRequest()` in `src/lib/customer-account.ts`: log the status and Shopify's `error` code, never the token.

### 5.5 Keep the site up if one collection fails (recommended)

In `getCatalogue()` (`src/lib/catalogue.ts`), use `Promise.allSettled` instead of `Promise.all` when fetching the collections. Log any collection that fails (`console.error('[catalogue] collection unavailable', handle)`) and leave it out, so one unpublished collection doesn't take down every page. Still throw if **all** collections fail.

### 5.6 Add `.env.example` (required)

`.gitignore` already allows `.env.example`. Create it with **names and comments only, no values**:

```bash
# Commerce mode: "shopify" to sell from Shopify. Leave empty for the local preview catalogue.
COMMERCE_PROVIDER=shopify
# The store's .myshopify.com address (not the custom domain). Must match src/data/shopify-mapping.json "store".
SHOPIFY_STORE_DOMAIN=
SHOPIFY_API_VERSION=2026-10
# Headless channel → Storefront API. The private token is preferred (server side only).
SHOPIFY_STOREFRONT_PRIVATE_TOKEN=
SHOPIFY_STOREFRONT_PUBLIC_TOKEN=
# Comma-separated extra checkout hosts, e.g. a custom shop domain, if checkoutUrl uses it.
SHOPIFY_CHECKOUT_HOSTS=
# Public HTTPS address of the website, no path. Required in Shopify mode.
SITE_URL=
# Upstash-compatible Redis REST endpoint. Required in Shopify mode (rate limiting) and for accounts.
KV_REST_API_URL=
KV_REST_API_TOKEN=
# Header your hosting provider overwrites with the real client IP (e.g. x-real-ip on Vercel).
TRUSTED_BUYER_IP_HEADER=
# Customer accounts (optional)
SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID=
SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_SECRET=
SESSION_SECRET=
CONTACT_EMAIL=
# Sync script only: NEVER set this on the hosting provider.
SHOPIFY_ADMIN_ACCESS_TOKEN=
```

Also add `.shopify-sync-cache.json` and `shopify-products.csv` to `.gitignore`.

### 5.7 Tests (required, small)

`package.json` runs `node --test tests/*.test.ts`. Add `tests/shopify-sync.test.ts` covering the **pure** mapping functions, which `sync-shopify.ts` should export separately from the network code:
- handle from title (`Petal & Heart` → `petal-and-heart`), and that all 121 are unique;
- a product with a single price → 1 variant with the right SKU and price;
- an option product (`JWL-007`, "Scalloped Moon") → 2 `Item` variants with the right prices;
- a product with no price → `DRAFT`;
- a sold-out product → tracked inventory with quantity 0;
- every category's products → the correct collection handles.

Also add `tests/catalogue-mapping.test.ts`: `shopify-mapping.json` `store` is a valid `.myshopify.com` address, and every key in `collections` is a category slug in `catalogue.json`.

`playwright.shopify.config.ts` / `npm run test:shopify` (an end-to-end check against the live store) is optional. If it's added, it should only browse, add to bag, and confirm the checkout page opens on Shopify's domain. It must never complete an order.

### 5.8 Don't change these

- Security behaviour in `request-security.ts`, the cookies, the `sameOrigin` check, the checkout host allowlist, and the token encryption in `customer-account.ts`.
- `catalogue.json`, `catalogue-aliases.json` and the images. They're the source data and stay as the local preview and fallback.
- `merchandising.json` stays as it is. `categoryCovers` uses **local** product IDs and is translated through the mapping automatically.

---

## 6. Hosting settings

On the hosting provider (production), set: `COMMERCE_PROVIDER=shopify`, `SHOPIFY_STORE_DOMAIN`, `SHOPIFY_API_VERSION`, `SHOPIFY_STOREFRONT_PRIVATE_TOKEN`, `SITE_URL` (HTTPS), `KV_REST_API_URL`, `KV_REST_API_TOKEN`, `TRUSTED_BUYER_IP_HEADER`, plus `SHOPIFY_CHECKOUT_HOSTS` if `test:shopify:check` says so. The customer account settings are only needed if accounts are being enabled.

Remove any old values that point at `evacreations-store.myshopify.com`, including its old tokens. Redeploy after changing anything.

Never set `SHOPIFY_ADMIN_ACCESS_TOKEN` on the hosting provider.

---

## 7. Order of work and checklist

1. [ ] Owner: plan, store details, INR, tax-inclusive prices, staff access (section 4, steps 1–4).
2. [ ] Owner or staff: Headless channel and Storefront token (step 5); Admin app token for syncing (step 6).
3. [ ] Developer: code changes in section 5 on a branch; `npm run typecheck` and `npm test` pass.
4. [ ] Developer, locally: `npm run shopify:sync` (dry run), check the plan, then `npm run shopify:sync -- --apply`.
5. [ ] Commit the updated `src/data/shopify-mapping.json` (now with `products`).
6. [ ] Owner: check products, images, prices, drafts and collections in admin; set up payments, shipping and policies (steps 7–9).
7. [ ] Developer: `npm run test:shopify:check` passes with the production settings.
8. [ ] Set the hosting settings (section 6) and deploy.
9. [ ] Manual check on the live site: home → each collection → product → add to bag → change quantity → remove → checkout opens on Shopify (don't pay) → search → old link `/products/catalogue-<uuid>` redirects to the new handle.
10. [ ] Optional: customer accounts (step 10 plus its settings), then test sign-in and sign-out.
11. [ ] Owner: ask Shopify Support to refund any charge on the old store. Don't delete the old store until the new site is confirmed working.

---

## 8. Open questions for the client (the sync works without these answers, using the defaults)

1. **Stock for the 108 "unconfirmed" products:** sell without tracking stock (default), or give a quantity for each?
2. **The 16 products with no price** (13 marked sold): give prices, or keep them as drafts (default)?
3. **Product descriptions:** all are empty. The default is a short generated description of dimensions and item type. Provide copy if they want something better.
4. **Custom domain:** if the shop gets a custom domain, checkout may use it. Add that host to `SHOPIFY_CHECKOUT_HOSTS`.

---

## 9. Troubleshooting

| What you see | Likely cause |
|---|---|
| "Shopify mappings do not match the configured store." | `SHOPIFY_STORE_DOMAIN` ≠ `store` in `shopify-mapping.json` (check capitals, spaces, or that it's the `.myshopify.com` address). |
| "The mapped collection "X" is unavailable." | Collection `X` is missing, has a different handle, or isn't published to the Headless channel. |
| "The shop could not complete this request." | Check the server logs (section 5.4): wrong token, missing token permissions, or API version. |
| Cart, search or checkout returns 503 | Redis settings missing or wrong. |
| 429 "Too many requests" for everyone | `TRUSTED_BUYER_IP_HEADER` isn't set, so all shoppers share one allowance. |
| 400 "A valid buyer IP is required." | The configured header isn't actually sent by the hosting provider. |
| 403 "Invalid request origin." | `SITE_URL` doesn't exactly match the address in the browser (www vs non-www, http vs https). |
| "Checkout domain has not been approved." | Add the host from the checkout link to `SHOPIFY_CHECKOUT_HOSTS`. |
| Products show but can't be added to bag | The variant isn't available for sale (tracked inventory at 0, or product not published to Headless). |
| Prices at checkout are higher than on the site | "Include tax in prices" is off, so GST is added a second time. |
