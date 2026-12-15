import test from 'node:test';
import assert from 'node:assert/strict';
import { shopDomain, apiVersion, siteOrigin, checkoutUrl } from '../src/lib/commerce-config';

const set = (env: Record<string, string | undefined>) => { for (const [k, v] of Object.entries(env)) v === undefined ? delete process.env[k] : (process.env[k] = v); };
const base = { SHOPIFY_STORE_DOMAIN: 'jbd5yg-sb.myshopify.com', SITE_URL: 'https://shop.example.com', COMMERCE_PROVIDER: 'shopify', SHOPIFY_CHECKOUT_HOSTS: undefined, SHOPIFY_API_VERSION: undefined };

test('shopDomain accepts only myshopify.com domains', () => {
  set(base); assert.equal(shopDomain(), 'jbd5yg-sb.myshopify.com');
  for (const bad of ['', 'example.com', 'evil.com/x.myshopify.com', 'a.myshopify.com.evil.com', 'https://a.myshopify.com', '-a.myshopify.com', 'a b.myshopify.com']) {
    set({ SHOPIFY_STORE_DOMAIN: bad }); assert.throws(() => shopDomain(), Error, bad);
  }
});
test('apiVersion accepts quarterly versions only', () => {
  set({ SHOPIFY_API_VERSION: '2026-10' }); assert.equal(apiVersion(), '2026-10');
  for (const bad of ['2026-11', 'unstable', '2026-10/../x', '']) { set({ SHOPIFY_API_VERSION: bad || ' ' }); assert.throws(() => apiVersion(), Error, bad); }
});
test('siteOrigin must be a bare HTTPS origin in Shopify mode', () => {
  set(base); assert.equal(siteOrigin(), 'https://shop.example.com');
  for (const bad of ['http://shop.example.com', 'https://u:p@shop.example.com', 'https://shop.example.com/path', 'https://shop.example.com/?a=1', 'https://shop.example.com/#x', 'ftp://shop.example.com']) {
    set({ ...base, SITE_URL: bad }); assert.throws(() => siteOrigin(), Error, bad);
  }
});
test('checkoutUrl only allows approved https hosts', () => {
  set(base);
  assert.ok(checkoutUrl('https://jbd5yg-sb.myshopify.com/cart/c/abc?key=1'));
  for (const bad of ['http://jbd5yg-sb.myshopify.com/c', 'https://evil.com/c', 'https://jbd5yg-sb.myshopify.com.evil.com/c', 'https://u:p@jbd5yg-sb.myshopify.com/c', 'https://jbd5yg-sb.myshopify.com:8443/c', 'https://other-store.myshopify.com/c', 'javascript:alert(1)'])
    assert.throws(() => checkoutUrl(bad), Error, bad);
  set({ SHOPIFY_CHECKOUT_HOSTS: 'Pay.Example.com, ' }); assert.ok(checkoutUrl('https://pay.example.com/c'));
});
