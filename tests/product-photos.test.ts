import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import photos from '../src/data/product-photos.json';
import data from '../src/data/catalogue.json';
import mapping from '../src/data/shopify-mapping.json';
import { getCatalogue, getProduct, withPhotos } from '../src/lib/catalogue';

const entries = Object.entries(photos as Record<string, { url: string }[]>);

test('extra photographs belong to real products and their files exist', () => {
  const ids = new Set(data.products.map(p => p.id));
  for (const [id, list] of entries) {
    assert.ok(ids.has(id), `unknown product ${id}`);
    for (const p of list) assert.ok(existsSync(join(import.meta.dirname, '..', 'public', p.url)), `missing ${p.url}`);
  }
});

test('extra photographs follow the main Shopify photograph, or lead when marked main', async () => {
  const [localId, extra] = entries[0];
  const mapped = (mapping.products as Record<string, { id: string; handle: string }>)[localId];
  const cdn = (n: number) => `https://cdn.shopify.com/${n}.webp`;
  const money = { amount: '100', currencyCode: 'INR' };
  const make = (id: string, handle: string) => ({
    id, handle, title: handle, description: '', createdAt: '', availableForSale: true, productType: '',
    images: { nodes: [1, 2].map(n => ({ url: cdn(n), altText: null, width: 1, height: 1 })) },
    priceRange: { minVariantPrice: money }, variants: { nodes: [], pageInfo: { hasNextPage: false } },
    specs: [], matching: null, chains: null,
  });
  const product = make(mapped.id, mapped.handle);
  const env = { ...process.env }, realFetch = globalThis.fetch;
  Object.assign(process.env, { COMMERCE_PROVIDER: 'shopify', SHOPIFY_STORE_DOMAIN: mapping.store, SHOPIFY_STOREFRONT_ACCESS_TOKEN: 'test', SHOPIFY_STOREFRONT_PRIVATE_TOKEN: 'test', SITE_URL: 'https://shop.example.com' });
  globalThis.fetch = (async (_: unknown, init?: RequestInit) => Response.json({ data: String(init?.body).includes('query Product(')
    ? { product }
    : { collection: { products: { nodes: [product, make('gid://shopify/Product/1', 'other')], pageInfo: { hasNextPage: false, endCursor: '' } } } } })) as typeof fetch;
  try {
    const expected = [cdn(1), ...extra.map(p => p.url), cdn(2)];
    const { products } = await getCatalogue();
    assert.deepEqual(products.find(p => p.id === mapped.id)!.images.map(i => i.url), expected);
    assert.deepEqual(products.find(p => p.handle === 'other')!.images.map(i => i.url), [cdn(1), cdn(2)]);
    const [leadId, lead] = entries.find(([, list]) => (list[0] as { main?: boolean }).main)!;
    const leadMapped = (mapping.products as Record<string, { id: string }>)[leadId];
    const base = products.find(p => p.handle === 'other')!;
    assert.deepEqual(withPhotos({ ...base, id: leadMapped.id }).images.map(i => i.url), [...lead.map(p => p.url), cdn(1), cdn(2)]);
    assert.deepEqual((await getProduct(mapped.handle))!.images.map(i => i.url), expected);
  } finally {
    globalThis.fetch = realFetch;
    for (const k of Object.keys(process.env)) if (!(k in env)) delete process.env[k];
    Object.assign(process.env, env);
  }
});
