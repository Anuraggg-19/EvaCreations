import test, { before } from 'node:test';
import assert from 'node:assert/strict';
process.env.SESSION_SECRET = 'a'.repeat(40);
let seal: (v: unknown) => string, unseal: (v: string) => any;
before(async () => { ({ seal, unseal } = await import('../src/lib/customer-account')); });

test('seal/unseal round-trips', () => {
  const v = { access_token: 't', n: 1, nested: { a: [1, 2] } };
  assert.deepEqual(unseal(seal(v)), v);
});
test('sealed values are not reusable ciphertexts (random IV) and hide plaintext', () => {
  const a = seal({ x: 'secret-token' }), b = seal({ x: 'secret-token' });
  assert.notEqual(a, b);
  assert.ok(!Buffer.from(a, 'base64url').toString('utf8').includes('secret-token'));
});
test('tampered or truncated values are rejected', () => {
  const s = seal({ x: 1 }), buf = Buffer.from(s, 'base64url'); buf[buf.length - 1] ^= 1;
  assert.throws(() => unseal(buf.toString('base64url')));
  assert.throws(() => unseal(s.slice(0, 20)));
  assert.throws(() => unseal(''));
});
test('a value sealed with another secret is rejected', () => {
  const s = seal({ x: 1 }); process.env.SESSION_SECRET = 'b'.repeat(40);
  assert.throws(() => unseal(s)); process.env.SESSION_SECRET = 'a'.repeat(40);
});
test('short secrets are refused', () => {
  process.env.SESSION_SECRET = 'short'; assert.throws(() => seal({})); process.env.SESSION_SECRET = 'a'.repeat(40);
});
