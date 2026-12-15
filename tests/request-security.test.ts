import test, { before } from 'node:test';
import assert from 'node:assert/strict';
Object.assign(process.env, { SITE_URL: 'https://shop.example.com', SHOPIFY_STORE_DOMAIN: 'jbd5yg-sb.myshopify.com', COMMERCE_PROVIDER: 'shopify' });
delete process.env.TRUSTED_BUYER_IP_HEADER;
let sameOrigin: any, readJson: any, buyerIp: any, failure: any, RequestError: any;
before(async () => { ({ sameOrigin, readJson, buyerIp, failure, RequestError } = await import('../src/lib/request-security')); });
const req = (headers: object, body?: string) => new Request('https://shop.example.com/api/x', { method: 'POST', headers: headers as Record<string, string>, body });

test('sameOrigin requires the exact site origin and rejects cross-site fetches', () => {
  assert.doesNotThrow(() => sameOrigin(req({ origin: 'https://shop.example.com' })));
  for (const h of [{}, { origin: 'https://evil.com' }, { origin: 'http://shop.example.com' }, { origin: 'https://www.shop.example.com' }, { origin: 'https://shop.example.com', 'sec-fetch-site': 'cross-site' }])
    assert.throws(() => sameOrigin(req(h)), (e: any) => e instanceof RequestError && e.status === 403);
});
test('readJson enforces content type, size and shape', async () => {
  const j = { 'content-type': 'application/json' };
  assert.deepEqual(await readJson(req(j, '{"a":1}')), { a: 1 });
  await assert.rejects(readJson(req({ 'content-type': 'text/plain' }, '{}')), (e: any) => e.status === 415);
  await assert.rejects(readJson(req(j, '[1]')), (e: any) => e.status === 400);
  await assert.rejects(readJson(req(j, 'not json')), (e: any) => e.status === 400);
  await assert.rejects(readJson(req(j, JSON.stringify({ a: 'x'.repeat(9000) }))), (e: any) => e.status === 413);
  await assert.rejects(readJson(req({ ...j, 'content-length': '999999' }, '{}')), (e: any) => e.status === 413);
});
test('buyerIp only trusts the configured header and validates it', () => {
  assert.equal(buyerIp(req({ 'x-forwarded-for': '1.2.3.4' })), undefined);
  process.env.TRUSTED_BUYER_IP_HEADER = 'x-real-ip';
  assert.equal(buyerIp(req({ 'x-real-ip': '203.0.113.9' })), '203.0.113.9');
  assert.equal(buyerIp(req({ 'x-real-ip': '2001:db8::1' })), '2001:db8::1');
  for (const bad of ['', 'abc', '1.2.3.4, 5.6.7.8', '999.1.1.1']) assert.throws(() => buyerIp(req(bad ? { 'x-real-ip': bad } : {})), (e: any) => e.status === 400);
  delete process.env.TRUSTED_BUYER_IP_HEADER;
});
test('failure() hides internal error messages and is never cached', async () => {
  const r = failure(new Error('token shpat_123 leaked'), 'Friendly');
  assert.equal(r.status, 503); assert.deepEqual(await r.json(), { error: 'Friendly' });
  assert.match(r.headers.get('cache-control')!, /no-store/);
  const limited = failure(new RequestError('slow down', 429)); assert.equal(limited.headers.get('retry-after'), '60');
});
