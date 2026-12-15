# EVA Creations: steps to finish payments and go live

Written for the store owner. Everything in sections 1–5 is done in **Shopify admin** (`Settings`), not in the website code. The developer handles section 6 and joins for the test order in section 5.

## How payments connect to the website (read this first)

- **Payments are not linked to products.** Payment methods are one setting for the whole store. Once a payment provider is switched on, every product can be paid for.
- The website does not take payments itself. When a customer presses **Checkout**, the site sends them to **Shopify's own secure checkout page**. Shopify shows the payment methods, the shipping options and the tax there.
- So the website needs **no code change** when payments are connected. But the checkout only works well if the Shopify settings in this list are complete.

## What is already done
- All 105 priced products and 8 collections are live on the website, with INR prices.
- The 16 products without a price are kept as drafts, so customers can't see them. Add their prices in Shopify when ready, then set them to **Active**.
- The website and the store are connected, and the browsing, search and bag work.

## 1. Payments: Settings → Payments
The page currently shows **no provider chosen**, and PayPal is "Inactive".

1. Create a **Razorpay account** at razorpay.com and finish its business verification (KYC: PAN, bank account, business details). This usually takes a few days and is done by the client, not by us.
2. In Shopify: **Settings → Payments → Choose a provider**. Search for **Razorpay** and select it. If it isn't in the list, look under **Settings → Apps and sales channels** for the Razorpay app, or ask Shopify Support which gateways are available for your store.
3. Enter the Razorpay keys when Shopify asks. Use **test keys first**.
4. Keep the payment methods you want (UPI, cards, netbanking, wallets). Save.
5. Shopify adds a **2% fee** on orders paid through third-party providers on the Basic plan, as the Payments page says. Razorpay charges its own fee on top. Tell the client so the prices are set with this in mind.
6. Optional: a **Manual payment method** such as Cash on Delivery, under "Manual payment methods". Decide whether to offer it.
7. Optional: **Payment capture method** (Settings → Payments): choose whether payment is taken at once ("automatically") or after you approve the order.

## 2. Shipping: Settings → Shipping and delivery
Without this, checkout shows "no shipping options" and nobody can pay.
- Set your shipping origin (address) under **Locations**.
- Create a shipping profile for India with rates (flat rate, free over a certain value, or by weight).
- Add international rates only if you ship abroad.

## 3. Taxes: Settings → Taxes and duties
- Open **India** and enter your GSTIN, if registered.
- Turn on **Include tax in prices**. Product prices already include GST, so this stops the tax being added again at checkout.

## 4. Store details and policies
- **Settings → General:** rename "My Store" to **EVA Creations**, check the contact email, store address and that the currency is **INR**.
- **Settings → Policies:** write or generate the refund, privacy, terms and shipping policies. The website's policy pages currently say "will be published".
- **Settings → Notifications:** check the order confirmation and shipping emails, and the sender email address.
- **Settings → Checkout:** choose whether customers can check out as guests, and whether to ask for a phone number (useful for delivery in India).
- **Settings → Customer accounts:** leave as it is unless sign-in changes are needed. Tell the developer if it is changed.

## 5. Test the whole thing before announcing it
1. Make sure Razorpay is in **test mode** (test keys). Do not use a real card yet.
2. Ask the developer to run the order test below, or do it yourself on https://evacreations.vercel.app (and later the final domain):
   - Add 2 products to the bag, one of them a two-item product (for example *Scalloped Moon*).
   - Press **Checkout**. Check you land on a Shopify page, the prices are in ₹, shipping appears and the total is right.
   - Pay with Razorpay's test card or UPI details from Razorpay's documentation.
   - Confirm the order appears in **Shopify admin → Orders**, and the confirmation email arrives.
3. Cancel and refund that test order in admin.
4. Switch Razorpay to **live keys**. Place **one real low-value order**, then refund it.
5. Remove the storefront password **only when you are ready to sell** (Online Store → Preferences → Password protection).

## 6. For the developer: domain and technical items
Do these when `evacreations.com` is ready. Keep them in order and redeploy after the settings change.
1. Add the domain in **Vercel → Settings → Domains**. Pick one main address (with or without `www`) and redirect the other to it.
2. Set `SITE_URL` in Vercel to that exact `https://` address, then redeploy. A mismatch makes adding to the bag fail with 403.
3. If customer accounts are in use: in Shopify's Customer Account API settings, change the callback, JavaScript origin and logout addresses to the new domain.
4. If checkout runs on a custom domain, add that host to `SHOPIFY_CHECKOUT_HOSTS`.
5. Confirm `TRUSTED_BUYER_IP_HEADER` is set in Vercel (for example `x-real-ip`), so visitors don't share one rate limit.
6. Re-run the checklist in `docs/MANUAL_TEST_CHECKLIST.md` on the final domain.
7. Update the sitemap submission in Google Search Console, if used.

## 7. Also remember
- The Shopify plan is on a **3-month trial at ₹20/month**. Put a reminder in the calendar before it ends, and make sure the card allows recurring payments.
- Turn on 2-step login for every Shopify user, and remove anyone who no longer needs access.
- Keep the Razorpay keys private. Never send them in chat or email.

## Launch checklist
- [ ] Razorpay verified and connected (test, then live)
- [ ] Shipping rates for India
- [ ] GST and "Include tax in prices"
- [ ] Store name, policies, notification emails
- [ ] Prices added for the 16 draft products (or decide to leave them off)
- [ ] Test order passes, then one real order refunded
- [ ] Storefront password removed
- [ ] Domain connected and re-tested
