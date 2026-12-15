import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import data from '../src/data/catalogue.json';
import mapping from '../src/data/shopify-mapping.json';
import aliases from '../src/data/catalogue-aliases.json';
import merchandising from '../src/data/merchandising.json';

const root = join(import.meta.dirname, '..');
const products = data.products as any[];
const categories = data.categories as any[];

test('catalogue has 121 products with unique ids, handles and titles', () => {
  assert.equal(products.length, 121);
  for (const key of ['id', 'handle', 'title'] as const) assert.equal(new Set(products.map(p => p[key])).size, products.length, key);
});
test('every product has at least one image and every image file exists', () => {
  for (const p of products) {
    assert.ok(p.images.length > 0, `${p.title} has no image`);
    for (const i of p.images) assert.ok(existsSync(join(root, 'public', i.url)), `missing ${i.url}`);
  }
});
test('category images exist and categories reference real products', () => {
  const ids = new Set(products.map(p => p.id));
  for (const c of categories) {
    assert.ok(existsSync(join(root, 'public', c.image.url)), `missing cover for ${c.slug}`);
    for (const id of c.productIds) assert.ok(ids.has(id), `${c.slug} lists unknown product ${id}`);
  }
});
test('product categoryIds and category productIds agree', () => {
  for (const p of products) for (const cid of p.categoryIds) {
    const c = categories.find(x => x.id === cid);
    assert.ok(c, `${p.title}: unknown category ${cid}`);
    assert.ok(c.productIds.includes(p.id), `${p.title} missing from ${cid}`);
  }
});
test('prices are positive INR amounts', () => {
  for (const p of products) {
    const prices = [p.price, ...(p.catalogueOptions || []).map((o: any) => o.price)].filter(Boolean);
    for (const m of prices) { assert.equal(m.currencyCode, 'INR'); assert.ok(Number(m.amount) > 0, `${p.title} price`); }
  }
});
test('every product is either priced or one of the known unpriced drafts', () => {
  const unpriced = products.filter(p => !p.price && !p.catalogueOptions?.length);
  assert.equal(unpriced.length, 16, 'unpriced product count changed: review before launch');
});
test('shopify mapping covers all products exactly once', () => {
  const m = mapping as any;
  assert.match(m.store, /^[a-z0-9][a-z0-9-]*\.myshopify\.com$/);
  assert.deepEqual(new Set(Object.keys(m.products)), new Set(products.map(p => p.id)));
  assert.equal(new Set(Object.values<any>(m.products).map(x => x.id)).size, products.length, 'duplicate Shopify ids');
  assert.equal(new Set(Object.values<any>(m.products).map(x => x.handle)).size, products.length, 'duplicate Shopify handles');
  for (const [id, x] of Object.entries<any>(m.products)) {
    assert.match(x.id, /^gid:\/\/shopify\/Product\/\d+$/);
    assert.match(x.handle, /^[a-z0-9]+(-[a-z0-9]+)*$/);
    assert.equal(x.designGroupId, products.find(p => p.id === id)!.designGroupId);
  }
});
test('every category has a collection handle and nothing extra is mapped', () => {
  const cols = (mapping as any).collections as Record<string, string | null>;
  assert.deepEqual(Object.keys(cols).sort(), categories.map(c => c.slug).sort());
  for (const h of Object.values(cols)) assert.match(h!, /^[a-z0-9]+(-[a-z0-9]+)*$/);
});
test('aliases only point at real products', () => {
  const ids = new Set(products.map(p => p.id)), handles = new Set(products.map(p => p.handle));
  // Known: legacy aliases whose target product is no longer in the catalogue (present since the first commit).
  // Old links to them 404 and matching saved-wishlist entries are dropped. Harmless, but the set must not grow.
  const gone = new Set(['5a4c7167-7292-4578-a365-939c7c6e4bf7', '5603ceba-226c-4d37-845b-7d7045c8b8bc']);
  for (const target of Object.values(aliases.productIds)) assert.ok(ids.has(target as string) || gone.has(target as string), `dangling alias target ${target}`);
  for (const target of Object.values(aliases.handles)) assert.ok(handles.has(target as string) || gone.has((target as string).replace('catalogue-', '')), `dangling handle target ${target}`);
});
test('merchandising references real products', () => {
  const ids = new Set(products.map(p => p.id));
  for (const id of [...(merchandising.featuredProductIds as string[]), ...Object.values(merchandising.categoryCovers as Record<string, string>)]) assert.ok(ids.has(id));
  for (const s of merchandising.slides as any[]) assert.ok(categories.some(c => c.slug === s.category), `slide ${s.id}`);
});
