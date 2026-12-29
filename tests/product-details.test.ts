import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import data from '../src/data/catalogue.json';
import mapping from '../src/data/shopify-mapping.json';
import merchandising from '../src/data/merchandising.json';
import photos from '../src/data/product-photos.json';
import care from '../src/data/care.json';
import { getCatalogue, getProduct, matchingPreviews } from '../src/lib/catalogue';
import { retiredPhoto } from '../src/lib/shopify';
import { writtenDescription } from '../src/lib/product-text';

const mapped = mapping.products as Record<string, { id: string; handle: string }>;
const preview = new Set(merchandising.previewProductIds);
const typeText = (p: (typeof data.products)[number]) => `${p.productType || 'Toe ring'}Dimensions: ${p.dimensions || ''}`;

async function withStore(published: typeof data.products, run: () => Promise<void>) {
  const nodes = published.map(p => ({
    id: mapped[p.id].id, handle: mapped[p.id].handle, title: p.title, createdAt: '', availableForSale: true, productType: '', description: typeText(p),
    images: { nodes: [{ url: 'https://cdn.shopify.com/old.webp', altText: null, width: 1, height: 1 }] },
    priceRange: { minVariantPrice: p.price || { amount: '1', currencyCode: 'INR' } },
    variants: { pageInfo: { hasNextPage: false }, nodes: (p.catalogueOptions?.length ? p.catalogueOptions : [{ label: 'Default Title', price: p.price }]).map((o, n) => ({
      id: `gid://shopify/ProductVariant/${n}`, title: o.label, availableForSale: true, price: o.price, compareAtPrice: null, selectedOptions: [] })) },
    specs: [], matching: null, chains: null,
  }));
  const collections = Object.fromEntries(Object.entries(mapping.collections as Record<string, string | null>).map(([slug, handle]) => [handle, nodes.filter((_, i) => published[i].categoryIds.includes(slug))]));
  const env = { ...process.env }, realFetch = globalThis.fetch;
  Object.assign(process.env, { COMMERCE_PROVIDER: 'shopify', SHOPIFY_STORE_DOMAIN: mapping.store, SHOPIFY_STOREFRONT_ACCESS_TOKEN: 'test', SHOPIFY_STOREFRONT_PRIVATE_TOKEN: 'test', SITE_URL: 'https://shop.example.com' });
  globalThis.fetch = (async (_: unknown, init?: RequestInit) => {
    const { query, variables } = JSON.parse(String(init?.body));
    return Response.json({ data: query.includes('query Product(')
      ? { product: nodes.find(p => p.handle === variables.handle) || null }
      : { collection: { products: { nodes: collections[variables.handle] || [], pageInfo: { hasNextPage: false, endCursor: '' } } } } });
  }) as typeof fetch;
  try { await run(); } finally {
    globalThis.fetch = realFetch;
    for (const k of Object.keys(process.env)) if (!(k in env)) delete process.env[k];
    Object.assign(process.env, env);
  }
}
const live = data.products.filter(p => p.price);

test('every live product has its own description, care text and known details', () => withStore(live, async () => {
  const { products } = await getCatalogue();
  const seen = new Set<string>();
  for (const p of products) {
    assert.ok(p.description.length > 40, `${p.title}: no description`);
    assert.doesNotMatch(p.description, /dimensions|draws the eye|â/i, p.title);
    assert.ok(!seen.has(p.description), `${p.title}: repeated description`);
    seen.add(p.description);
    assert.ok(care[p.categoryIds[0] as keyof typeof care], `${p.title}: no care text`);
  }
  for (const p of live.filter(p => !p.catalogueOptions?.length)) {
    const page = (await getProduct(mapped[p.id].handle))!;
    assert.equal(page.dimensions, p.dimensions, p.title);
    assert.equal(page.source, 'shopify');
  }
}));

test('unpriced designs are shown without a price until Shopify publishes them', () => withStore(live, async () => {
  const { products } = await getCatalogue();
  assert.equal(preview.size, 11);
  for (const id of preview) {
    const design = data.products.find(p => p.id === id)!;
    const listed = products.filter(p => p.id === mapped[id].id);
    assert.equal(listed.length, 1, design.title);
    const page = (await getProduct(mapped[id].handle))!;
    assert.deepEqual([page.title, page.price, page.available, page.variants, page.categoryIds], [design.title, null, false, [], design.categoryIds]);
    assert.ok(page.images.length >= 3);
    // The client's working notes and costs never reach the browser.
    for (const key of ['provenance', 'searchAliases', 'catalogueOptions', 'designGroupId']) assert.ok(!(key in listed[0]), key);
  }
  assert.deepEqual((await matchingPreviews('petal kiss')).map(p => p.title), ['Petal Kiss']);
  assert.deepEqual(await matchingPreviews('no such thing'), []);
}));

test('a preview gives way once its design is published', () => {
  const kiss = { ...data.products.find(p => p.title === 'Petal Kiss')!, price: { amount: '900', currencyCode: 'INR' } } as (typeof data.products)[number];
  return withStore([...live, kiss], async () => {
    const found = (await getCatalogue()).products.filter(p => p.title === 'Petal Kiss');
    assert.deepEqual(found.map(p => [p.source, p.price?.amount]), [['shopify', '900']]);
    assert.deepEqual(await matchingPreviews('petal kiss'), []);
  });
});

test('photographs from the client exist, and lead with the styled one', () => {
  const led = Object.values(photos as Record<string, { url: string; main?: boolean }[]>).filter(list => list[0].main);
  assert.equal(led.length, 90);
  for (const list of led) for (const p of list) assert.ok(existsSync(join(import.meta.dirname, '..', 'public', p.url)), p.url);
});

test('text written in Shopify is kept, and size-only text is not', () => {
  for (const text of ['Toe ringDimensions: 8 × 18MM', 'Thumb toe ring', 'Pendant + chainDimensions: 1MMEarrings: 1MMPendant + chain: 2MM', 'Anklet\nDimensions: 10.5 INCHES LENGTH'])
    assert.equal(writtenDescription(text), '', text);
  assert.equal(writtenDescription('A ring with a leaf.\nDimensions: 8MM'), 'A ring with a leaf.');
});

test('the old dark-cloth photographs are gone, and new Shopify uploads still show', async () => {
  const file = (n: number) => `https://cdn.shopify.com/s/files/eva-${data.products[0].id}-${String(n).repeat(64)}.webp?v=1`;
  assert.ok(retiredPhoto(file(1), 1200, 900) && retiredPhoto(file(1), 900, 1200));
  assert.ok(!retiredPhoto(file(1), 1254, 1254));
  assert.ok(!retiredPhoto('https://cdn.shopify.com/s/files/my-new-photo.jpg?v=1', 900, 1200));
  const { products } = await getCatalogue();
  for (const p of products) {
    assert.ok(p.images.length > 0, `${p.title} has no photograph`);
    for (const i of p.images) assert.ok(i.width === i.height || !/[0-9a-f]{64}/.test(i.url), `${p.title}: ${i.url}`);
  }
});
