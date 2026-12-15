import test, { before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';

const SITE = 'https://shop.example.com', SHOP = 'jbd5yg-sb.myshopify.com';
Object.assign(process.env, {
  COMMERCE_PROVIDER: 'shopify', SITE_URL: SITE, SHOPIFY_STORE_DOMAIN: SHOP, SHOPIFY_STOREFRONT_PRIVATE_TOKEN: 'test-token',
  KV_REST_API_URL: 'https://kv.example.com', KV_REST_API_TOKEN: 'kv-token', SESSION_SECRET: 's'.repeat(40),
});
delete process.env.TRUSTED_BUYER_IP_HEADER; delete process.env.SHOPIFY_CHECKOUT_HOSTS;
for (const k of ['SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID', 'SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_SECRET']) delete process.env[k];

const money = { amount: '1731.0', currencyCode: 'INR' };
const cart = (checkoutUrl = `https://${SHOP}/cart/c/abc?key=k`) => ({ id: 'gid://shopify/Cart/c1', checkoutUrl, totalQuantity: 1, cost: { subtotalAmount: money, totalAmount: money },
  lines: { nodes: [{ id: 'gid://shopify/CartLine/1', quantity: 1, cost: { totalAmount: money }, merchandise: { id: 'gid://shopify/ProductVariant/1', title: 'Default', price: money, image: null, product: { title: 'Daisy Crown', handle: 'daisy-crown' } } }], pageInfo: { hasNextPage: false, endCursor: null } } });

let redisCount = 1, shopify: (q: string, vars: any) => { status?: number; body: any }, shopifyCalls: string[] = [];
const realFetch = globalThis.fetch;
before(() => {
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = new URL(typeof input === 'string' ? input : input.url ?? input.href);
    if (url.host === 'kv.example.com') return Response.json({ result: JSON.parse(init.body)[0] === 'EVAL' ? redisCount : null });
    if (url.host === SHOP) {
      const { query, variables } = JSON.parse(init.body); shopifyCalls.push(/(?:query|mutation)\s+(\w+)/.exec(query)![1]);
      const r = shopify(query, variables); return Response.json(r.body, { status: r.status ?? 200 });
    }
    throw new Error('Unexpected network call to ' + url.host);
  }) as typeof fetch;
});
beforeEach(() => { redisCount = 1; shopifyCalls = []; shopify = () => { throw new Error('unexpected Shopify call'); }; });
process.on('exit', () => { globalThis.fetch = realFetch; });

const post = (path: string, body: unknown, headers: Record<string, string> = {}) => new NextRequest(SITE + path, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body),
  headers: { origin: SITE, 'content-type': 'application/json', ...headers } });
const add = (extra: object = {}) => ({ action: 'add', merchandiseId: 'gid://shopify/ProductVariant/1', quantity: 1, ...extra });

test('cart POST rejects bad origin, content type and malformed input before touching Shopify', async () => {
  const { POST } = await import('../src/app/api/cart/route');
  assert.equal((await POST(post('/api/cart', add(), { origin: 'https://evil.com' }))).status, 403);
  assert.equal((await POST(post('/api/cart', add(), { 'sec-fetch-site': 'cross-site' }))).status, 403);
  assert.equal((await POST(post('/api/cart', add(), { 'content-type': 'text/plain' }))).status, 415);
  const bad: object[] = [{ action: 'drop' }, add({ quantity: 0 }), add({ quantity: 100 }), add({ quantity: 1.5 }), add({ quantity: '2' }), add({ merchandiseId: 'gid://shopify/Product/1' }),
    add({ merchandiseId: '1 OR 1=1' }), add({ merchandiseId: undefined }), { action: 'update', lineId: 'gid://shopify/ProductVariant/1', quantity: 1 }, { action: 'remove' }];
  for (const b of bad) assert.equal((await POST(post('/api/cart', b))).status, 400, JSON.stringify(b));
  assert.deepEqual(shopifyCalls, []);
});
test('cart POST is rate limited with Retry-After', async () => {
  const { POST } = await import('../src/app/api/cart/route');
  redisCount = 41; const r = await POST(post('/api/cart', add()));
  assert.equal(r.status, 429); assert.equal(r.headers.get('retry-after'), '60');
});
test('cart add creates a cart, hides cart id/checkout url from the browser and sets a hardened cookie', async () => {
  const { POST } = await import('../src/app/api/cart/route');
  shopify = q => ({ body: { data: { cartCreate: { cart: cart(), userErrors: [] } } } });
  const r = await POST(post('/api/cart', add())); assert.equal(r.status, 200);
  const text = await r.text(); assert.ok(!text.includes('checkoutUrl') && !text.includes('gid://shopify/Cart/'), 'cart id or checkout url leaked to client');
  const cookie = r.headers.get('set-cookie')!; assert.match(cookie, /eva_cart=/); for (const f of [/HttpOnly/i, /Secure/i, /SameSite=lax/i, /Path=\//]) assert.match(cookie, f);
  assert.match(r.headers.get('cache-control')!, /no-store/);
});
test('cart GET without a cookie returns an empty cart and does not call Shopify', async () => {
  const { GET } = await import('../src/app/api/cart/route');
  const r = await GET(new NextRequest(SITE + '/api/cart')); assert.deepEqual(await r.json(), { cart: null }); assert.deepEqual(shopifyCalls, []);
});
test('Shopify outages and user errors never leak internals', async () => {
  const { POST } = await import('../src/app/api/cart/route');
  shopify = () => ({ status: 500, body: { errors: 'boom shpat_secret' } });
  const r = await POST(post('/api/cart', add())); assert.equal(r.status, 503);
  const text = JSON.stringify(await r.json()); assert.ok(!/shpat|boom|test-token/.test(text), text);
  shopify = () => ({ body: { errors: [{ message: 'Access denied for cartCreate field', extensions: { code: 'ACCESS_DENIED' } }] } });
  const r2 = await POST(post('/api/cart', add())); assert.equal(r2.status, 503); assert.ok(!JSON.stringify(await r2.json()).includes('Access denied'));
});
test('cart update/remove with an expired bag returns 409 and clears the cookie', async () => {
  const { POST } = await import('../src/app/api/cart/route');
  shopify = () => ({ body: { data: { cart: null } } });
  const r = await POST(post('/api/cart', { action: 'remove', lineId: 'gid://shopify/CartLine/1' }, { cookie: 'eva_cart=gid%3A%2F%2Fshopify%2FCart%2Fold' }));
  assert.equal(r.status, 409); assert.match(r.headers.get('set-cookie') || '', /eva_cart=;/);
});
test('checkout requires origin, a bag, and an approved checkout host', async () => {
  const { POST } = await import('../src/app/api/checkout/route');
  assert.equal((await POST(post('/api/checkout', {}, { origin: 'https://evil.com' }))).status, 403);
  assert.equal((await POST(post('/api/checkout', {}))).status, 409);
  const ck = { cookie: 'eva_cart=gid%3A%2F%2Fshopify%2FCart%2Fc1' };
  shopify = q => ({ body: { data: q.includes('cartBuyerIdentityUpdate') ? { cartBuyerIdentityUpdate: { cart: cart(), userErrors: [] } } : { cart: cart() } } });
  const ok = await POST(post('/api/checkout', {}, ck)); assert.equal(ok.status, 200); assert.equal((await ok.json()).url, `https://${SHOP}/cart/c/abc?key=k`);
  shopify = q => ({ body: { data: q.includes('cartBuyerIdentityUpdate') ? { cartBuyerIdentityUpdate: { cart: cart('https://evil.com/steal'), userErrors: [] } } : { cart: cart('https://evil.com/steal') } } });
  const evil = await POST(post('/api/checkout', {}, ck)); assert.equal(evil.status, 503); assert.ok(!(await evil.text()).includes('evil.com'));
});
test('search handles short, long and hostile queries', async () => {
  const { GET } = await import('../src/app/api/search/route');
  assert.deepEqual(await (await GET(new NextRequest(SITE + '/api/search?q=a'))).json(), { products: [] });
  let seen = ''; shopify = (_q, v) => { seen = v.query; return { body: { data: { predictiveSearch: { products: [] } } } }; };
  const r = await GET(new NextRequest(SITE + '/api/search?q=' + encodeURIComponent('x'.repeat(500) + '"} OR {"'))); assert.equal(r.status, 200); assert.ok(seen.length <= 100);
  shopify = () => ({ status: 500, body: {} }); assert.equal((await GET(new NextRequest(SITE + '/api/search?q=ring'))).status, 503);
});
test('search returns only the fields the dropdown needs, in local and Shopify mode', async () => {
  const { GET } = await import('../src/app/api/search/route');
  const check = async () => {
    const r = await GET(new NextRequest(SITE + '/api/search?q=moon')); assert.equal(r.status, 200);
    const { products } = await r.json(); assert.ok(products.length > 0);
    for (const p of products) { for (const k of Object.keys(p)) assert.ok(['availabilityStatus', 'handle', 'id', 'images', 'price', 'title'].includes(k), `unexpected field ${k}`); for (const k of ['handle', 'id', 'images', 'price', 'title']) assert.ok(k in p, `missing ${k}`); assert.ok(p.images.length <= 1); }
    assert.ok(!JSON.stringify(products).match(/provenance|originalGst|csvRow|primarySource|weight/));
  };
  const keep = process.env.COMMERCE_PROVIDER; process.env.COMMERCE_PROVIDER = 'local'; await check();
  process.env.COMMERCE_PROVIDER = 'shopify';
  const node = { id: 'gid://shopify/Product/1', handle: 'scalloped-moon', title: 'Scalloped Moon', description: 'd', createdAt: 'x', availableForSale: true,
    images: { nodes: [1, 2].map(i => ({ url: `https://cdn.shopify.com/${i}.jpg`, altText: null, width: 1, height: 1 })) }, priceRange: { minVariantPrice: money }, variants: { nodes: [], pageInfo: { hasNextPage: false } } };
  shopify = () => ({ body: { data: { predictiveSearch: { products: [node] } } } }); await check();
  process.env.COMMERCE_PROVIDER = keep;
});
test('account routes fail safe when customer accounts are not configured', async () => {
  const account = await import('../src/app/api/account/route'), login = await import('../src/app/api/account/login/route'),
    callback = await import('../src/app/api/account/callback/route'), logout = await import('../src/app/api/account/logout/route'), status = await import('../src/app/api/account/session/route');
  assert.deepEqual(await (await account.GET(new NextRequest(SITE + '/api/account'))).json(), { configured: false, customer: null });
  assert.deepEqual(await (await status.GET(new NextRequest(SITE + '/api/account/session'))).json(), { authenticated: false });
  const l = await login.GET(new NextRequest(SITE + '/api/account/login')); assert.equal(l.status, 307); assert.match(l.headers.get('location')!, /status=unavailable/);
  const c = await callback.GET(new NextRequest(SITE + '/api/account/callback?code=x&state=y', { headers: { cookie: 'eva_session=' + 'A'.repeat(43) } }));
  assert.match(c.headers.get('location')!, /status=error/); assert.ok(!(c.headers.get('set-cookie') || '').includes('eva_session=A'));
  assert.equal((await logout.POST(post('/api/account/logout', {}, { origin: 'https://evil.com' }))).status, 403);
  assert.deepEqual(shopifyCalls, []);
});
test('local preview mode is read-only', async () => {
  const keep = process.env.COMMERCE_PROVIDER; process.env.COMMERCE_PROVIDER = 'local';
  const { POST, GET } = await import('../src/app/api/cart/route'), checkout = await import('../src/app/api/checkout/route');
  assert.equal((await POST(post('/api/cart', add()))).status, 503);
  assert.equal((await checkout.POST(post('/api/checkout', {}))).status, 503);
  assert.deepEqual(await (await GET(new NextRequest(SITE + '/api/cart'))).json(), { cart: null });
  process.env.COMMERCE_PROVIDER = keep;
});
