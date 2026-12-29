import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import pieces from '../src/data/product-pieces.json';
import data from '../src/data/catalogue.json';
import mapping from '../src/data/shopify-mapping.json';
import { getCatalogue, getProduct } from '../src/lib/catalogue';
import { publicCart } from '../src/lib/cart-response';
import { matchesPieceQuery } from '../src/lib/pieces';

const galleries = pieces as Record<string, Record<'earrings' | 'pendant', { url: string }[]>>;
const mapped = mapping.products as Record<string, { id: string; handle: string }>;
const designs = data.products.filter(p => galleries[p.id]);

test('every design sold as two pieces has separate photographs for each', () => {
  const pairs = data.products.filter(p => p.categoryIds.length > 1);
  assert.deepEqual(new Set(designs.map(p => p.id)), new Set(pairs.map(p => p.id)));
  for (const { earrings, pendant } of Object.values(galleries)) {
    assert.ok(earrings.length && pendant.length);
    const shared = earrings.filter(a => pendant.some(b => a.url === b.url));
    assert.deepEqual(shared, []);
    for (const p of [...earrings, ...pendant]) assert.ok(existsSync(join(import.meta.dirname, '..', 'public', p.url)), `missing ${p.url}`);
  }
});

async function withStore(run: () => Promise<void>) {
  const nodes = designs.map((p, i) => ({
    id: mapped[p.id].id, handle: mapped[p.id].handle, title: p.title, createdAt: '', availableForSale: true, productType: 'Pendant',
    description: `Earrings\nDimensions: 1MM\nEarrings: 1MM\n${p.catalogueOptions![1].label}: 2MM`,
    images: { nodes: [{ url: 'https://cdn.shopify.com/set.webp', altText: null, width: 1, height: 1 }] },
    priceRange: { minVariantPrice: { amount: '1', currencyCode: 'INR' } },
    variants: { pageInfo: { hasNextPage: false }, nodes: p.catalogueOptions!.map((o, n) => ({
      id: `gid://shopify/ProductVariant/${i}${n}`, title: o.label, availableForSale: o.label === 'Earrings', price: o.price, compareAtPrice: null, selectedOptions: [] })) },
    specs: [], matching: null, chains: null,
  }));
  const byCollection = Object.fromEntries(Object.entries(mapping.collections as Record<string, string | null>).map(([slug, handle]) =>
    [handle, nodes.filter((_, i) => designs[i].categoryIds.includes(slug))]));
  const env = { ...process.env }, realFetch = globalThis.fetch;
  Object.assign(process.env, { COMMERCE_PROVIDER: 'shopify', SHOPIFY_STORE_DOMAIN: mapping.store, SHOPIFY_STOREFRONT_ACCESS_TOKEN: 'test', SHOPIFY_STOREFRONT_PRIVATE_TOKEN: 'test', SITE_URL: 'https://shop.example.com' });
  globalThis.fetch = (async (_: unknown, init?: RequestInit) => {
    const { query, variables } = JSON.parse(String(init?.body));
    return Response.json({ data: query.includes('query Product(')
      ? { product: nodes.find(p => p.handle === variables.handle) || null }
      : { collection: { products: { nodes: byCollection[variables.handle] || [], pageInfo: { hasNextPage: false, endCursor: '' } } } } });
  }) as typeof fetch;
  try { await run(); } finally {
    globalThis.fetch = realFetch;
    for (const k of Object.keys(process.env)) if (!(k in env)) delete process.env[k];
    Object.assign(process.env, env);
  }
}

test('Shopify designs are listed as separate earrings and pendants', () => withStore(async () => {
  const { products, categories } = await getCatalogue();
  assert.equal(products.filter(p => p.source === 'shopify').length, designs.length * 2);
  for (const design of designs) for (const option of design.catalogueOptions!) {
    const kind = option.label === 'Earrings' ? 'earrings' : 'pendant';
    const handle = `${mapped[design.id].handle}-${kind}`;
    const listed = products.find(p => p.handle === handle)!;
    assert.deepEqual(listed.categoryIds, [option.categoryId], handle);
    assert.deepEqual(listed.images.map(i => i.url), galleries[design.id][kind].map(i => i.url));
    const page = (await getProduct(handle))!;
    assert.equal(page.handle, handle);
    assert.deepEqual(page.variants.map(v => v.title), [option.label]);
    assert.deepEqual(page.price, option.price);
    assert.equal(page.available, kind === 'earrings');
    assert.equal(page.dimensions, option.dimensions);
    assert.ok(page.description.length > 40 && !/dimensions|\dMM/i.test(page.description), page.description);
    assert.equal(page.matchingPiece?.handle, `${mapped[design.id].handle}-${kind === 'earrings' ? 'pendant' : 'earrings'}`);
  }
  for (const c of categories.filter(c => ['earrings', 'pendants'].includes(c.slug))) assert.notEqual(c.image.url, 'https://cdn.shopify.com/set.webp');
  // Old links to the whole design still resolve to one of its pieces.
  assert.match((await getProduct('scalloped-moon'))!.handle, /^scalloped-moon-(earrings|pendant)$/);
  assert.equal(await getProduct('does-not-exist-earrings'), null);
}));

test('the bag shows the chosen piece, and searches keep to it', async () => {
  const line = (handle: string, title: string) => ({ id: '1', quantity: 1, merchandise: { id: 'v', title, image: { url: 'set', altText: null }, product: { title: 'x', handle } } });
  const cart = publicCart({ id: 'c', checkoutUrl: '', totalQuantity: 3, cost: {}, lines: { nodes: [line('scalloped-moon', 'Earrings'), line('sweetheart-duet', 'Pendant + chain'), line('mint-kites', 'Default Title')] } } as any)!;
  assert.deepEqual(cart.lines.nodes.map(l => [l.merchandise.product.handle, l.merchandise.image!.url]), [
    ['scalloped-moon-earrings', '/catalogue/scalloped-moon-earrings.webp'],
    ['sweetheart-duet-pendant', '/catalogue/sweetheart-duet-pendant.webp'],
    ['mint-kites', '/catalogue/mint-kites.webp']]);
  const { products } = await getCatalogue();
  const kinds = (q: string) => new Set(products.filter(p => p.design && matchesPieceQuery(p, q)).map(p => p.design!.kind));
  assert.deepEqual(kinds('pearl earrings'), new Set(['earrings']));
  assert.deepEqual(kinds('pendant'), new Set(['pendant']));
  assert.equal(kinds('scalloped').size, 2);
});
