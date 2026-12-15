# EVA Creations: manual test checklist

Run on the **live HTTPS site** (not localhost). Tick each box and note the date and tester.
Use a phone as well as a laptop. **Never complete a real order with a real card** until section 6 says payments are live; use Shopify's Bogus Gateway or test mode where noted.

## 1. Catalogue and content
- [ ] Home page loads, hero slides change, no broken images.
- [ ] All 8 collections open (earrings, pendants, pendant-necklaces, rings, toe-rings, anklets, mangalsutra, jewellery-sets) and each shows products. Counts match Shopify admin (121 products in total; some appear in two collections).
- [ ] "All jewellery" shows every active product once.
- [ ] Open 10 random products, including one with **two items** (e.g. *Scalloped Moon*), one **multi-image** product, and one **draft/unpriced** product. Check price (₹), photos, dimensions, item picker.
- [ ] Draft products (no price) are **not** visible anywhere, including search and sitemap.
- [ ] Prices match Shopify admin and are **GST-inclusive** (checkout must not add GST on top).
- [ ] Sorting and filtering in a collection work. Wishlist add/remove works and survives a reload.
- [ ] Typos or placeholder text: About, Contact, Appointment, footer, policies. Policy pages still say "will be published" until the client writes them.
- [ ] A non-existent address (`/products/xyz`, `/collections/xyz`) shows a friendly "not found" page.

## 2. Bag and checkout (use Shopify test mode / Bogus Gateway)
- [ ] Add to bag from a product page; the bag drawer opens with the right item and price.
- [ ] Choose each variant of a two-item product; the right price is added.
- [ ] Change quantity, remove an item, add several items; totals are correct.
- [ ] Refresh the page and close/reopen the browser: the bag is still there (10 days).
- [ ] "Buy now" goes straight to Shopify checkout with the right item.
- [ ] Checkout is on the **Shopify domain over HTTPS**, shows ₹ prices, correct totals, shipping to an Indian address, and the discount/GST lines you expect.
- [ ] Sold-out items cannot be added. The button reads "Sold out" or "Unavailable".
- [ ] Try quantity 99 and 100, and a 100+ line bag. The site should refuse politely, not crash.
- [ ] After a test order: order confirmation email arrives, order shows in Shopify admin with correct SKU (`JWL-…`).
- [ ] Cancel or refund the test order in admin.

## 3. Search
- [ ] Search by a product name, by a type ("toe ring"), by a design ID. Results appear.
- [ ] Search with nonsense, with 1 letter, with symbols (`"`, `'`, `<script>`). No error page, nothing is executed.
- [ ] Search results page and the dropdown agree.

## 4. Customer account (only if enabled)
- [ ] Sign in opens Shopify's login and returns to `/account`. Orders and addresses show.
- [ ] Header shows signed-in state. Sign out clears it and the bag.
- [ ] Open `/account` in a second browser: it shows "sign in", not the other session.
- [ ] Press Cancel on Shopify's login page: you return to the site without an error.
- [ ] Wait out the session (or delete the `eva_session` cookie): you are asked to sign in again, and shopping as a guest still works.

## 5. Security checks (you can do these without special tools)
- [ ] Site loads **only over HTTPS**; `http://` redirects to `https://`; no mixed-content warning (padlock stays closed).
- [ ] View source / DevTools → Network on a product page: **no** access tokens, `shpat_`, `SESSION_SECRET`, Redis URL or cart IDs appear in page source or in `/api/cart` responses.
- [ ] DevTools → Application → Cookies: `eva_cart` and `eva_session` are **HttpOnly, Secure, SameSite=Lax**.
- [ ] `https://<site>/.env`, `/package.json`, `/src/data/catalogue.json`, `/.git/config` all return 404.
- [ ] `https://<site>/robots.txt` allows `/` and blocks `/api/`, `/account`, `/cart`, `/wishlist`, `/search`. `https://<site>/sitemap.xml` lists the 8 collections and the active products only.
- [ ] Paste the URL into https://securityheaders.com and https://www.ssllabs.com/ssltest/. Expect no red items. **Known to-do:** the strict Content-Security-Policy is still in *report-only* mode.
- [ ] Try the site inside an iframe on another page (e.g. a local HTML file). It must refuse to load (clickjacking protection).
- [ ] Hit "Add to bag" 50+ times quickly. After the limit you should see "Too many requests", not a crash. **Check it isn't blocking all visitors** by trying from a phone on mobile data at the same time.
- [ ] Shopify admin → Settings → Users: only the people who should have access. Staff have the minimum permissions. **2-step login is on for the owner and every staff account.**
- [ ] Vercel → Settings → Environment Variables: no secret is marked as exposed to the browser (nothing starting with `NEXT_PUBLIC_`). `SHOPIFY_ADMIN_ACCESS_TOKEN` is **not** set. Old store tokens are removed.
- [ ] GitHub: the repo is private, `main` is protected, and no `.env` file has ever been committed.

## 6. Payments, DNS and go-live (still to do)
- [ ] Payments: Shopify Payments (or Razorpay/other) activated with the client's KYC and bank account. **Run one real low-value order and refund it** before launch.
- [ ] Shipping: rates for India are set, and a domestic and (if offered) international address both get a rate.
- [ ] Taxes: "Include tax in prices" is on, and GSTIN is entered if registered.
- [ ] Policies: refund, shipping, privacy, terms (Shopify admin → Settings → Policies) are written. The site links to them.
- [ ] Remove the Shopify **storefront password** only when ready to sell (the Online Store channel is currently locked; the website still works because it uses the Headless channel).
- [ ] DNS: custom domain added in Vercel, `SITE_URL` updated to the final `https://` address, redeployed. Both `www` and the bare domain work and redirect to one. SSL certificate is issued.
- [ ] If the checkout uses a custom domain, add its host to `SHOPIFY_CHECKOUT_HOSTS`.
- [ ] If customer accounts are used: callback, origin and logout URLs in Shopify's Customer Account API settings are changed to the final domain.
- [ ] Order and contact emails: sender address set, test email lands in the inbox and not spam. `CONTACT_EMAIL` is correct.
- [ ] Shopify subscription: card on file with recurring payments allowed, and billing email goes to the **client** (the ₹20 trial ends after 3 months; set a reminder).
- [ ] Backups: export products (Shopify admin → Products → Export) and keep a copy. Redis (Upstash) plan is not on a limit that could suddenly stop sessions.

## 7. Devices, speed, accessibility
- [ ] Chrome, Safari (iPhone), Firefox, Edge. Phone widths 360 px and 390 px.
- [ ] Pages feel quick on mobile data. Run Lighthouse (Chrome DevTools); aim for 80+ on Performance and 90+ on Accessibility and SEO.
- [ ] Keyboard only: Tab through the header, product page and bag. Focus is visible and you can add to bag and close the drawer with the keyboard.
- [ ] Images have alt text. Text is readable with the browser zoomed to 200%.

## 8. After launch (monthly)
- [ ] Vercel and Shopify dashboards: any errors? In Vercel → Logs search for `[shopify]` and `[catalogue]` lines.
- [ ] Place one test order and run the section 2 checks.
- [ ] Update packages (`npm audit`, `npm outdated`) and check Shopify's API version is still supported (the site uses `2026-10`; Shopify retires versions after about a year).
