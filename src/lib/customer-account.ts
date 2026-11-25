import 'server-only';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { apiVersion, shopDomain } from './commerce-config';
import { sharedStoreConfigured } from './shared-store';
export { siteOrigin } from './commerce-config';

export const accountConfigured = () => !!(process.env.SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID && process.env.SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_SECRET && (process.env.SESSION_SECRET?.length || 0) >= 32 && process.env.SHOPIFY_STORE_DOMAIN && sharedStoreConfigured());
export type Tokens = {access_token: string; refresh_token?: string; expires_at: number};
export class SessionExpired extends Error {}
function key() {
  const secret = process.env.SESSION_SECRET || '';
  if (secret.length < 32) throw new Error('Account session security is not configured.');
  return createHash('sha256').update(secret).digest();
}
const aad = Buffer.from('eva-server-session-v1');
export function seal(value: unknown) {
  const iv = randomBytes(12), cipher = createCipheriv('aes-256-gcm', key(), iv);
  cipher.setAAD(aad);
  const bytes = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), bytes]).toString('base64url');
}
export function unseal<T>(value: string): T {
  const b = Buffer.from(value, 'base64url'), decipher = createDecipheriv('aes-256-gcm', key(), b.subarray(0, 12));
  decipher.setAAD(aad); decipher.setAuthTag(b.subarray(12, 28));
  return JSON.parse(Buffer.concat([decipher.update(b.subarray(28)), decipher.final()]).toString('utf8'));
}
type Discovery = {authorization_endpoint: string; token_endpoint: string; end_session_endpoint: string; jwks_uri: string; issuer: string; graphql_api: string};
let cached: {key: string; expires: number; data: Discovery} | undefined;
export async function discovery(): Promise<Discovery> {
  const domain = shopDomain(), version = apiVersion(), cacheKey = domain + version;
  if (cached?.key === cacheKey && cached.expires > Date.now()) return cached.data;
  const options = {cache: 'no-store' as const, redirect: 'error' as const, signal: AbortSignal.timeout(10000)};
  const [oidcResponse, apiResponse] = await Promise.all([fetch('https://' + domain + '/.well-known/openid-configuration', options), fetch('https://' + domain + '/.well-known/customer-account-api', options)]);
  if (!oidcResponse.ok || !apiResponse.ok) throw new Error('Customer accounts are temporarily unavailable.');
  const oidc = await oidcResponse.json(), api = await apiResponse.json();
  const data: Discovery = {...oidc, graphql_api: api.graphql_api};
  for (const field of ['authorization_endpoint', 'token_endpoint', 'end_session_endpoint', 'jwks_uri', 'issuer', 'graphql_api'] as const) {
    if (typeof data[field] !== 'string') throw new Error('Invalid account discovery response.');
    const url = new URL(data[field]);
    if (url.protocol !== 'https:' || url.username || url.password || url.port || url.hash) throw new Error('Invalid account discovery endpoint.');
  }
  const graphql = new URL(data.graphql_api);
  if (!/\/api\/\d{4}-\d{2}\/graphql$/.test(graphql.pathname)) throw new Error('Unrecognized Customer Account API endpoint.');
  graphql.pathname = graphql.pathname.replace(/\/api\/\d{4}-\d{2}\//, '/api/' + version + '/');
  data.graphql_api = graphql.toString();
  cached = {key: cacheKey, expires: Date.now() + 300000, data};
  return data;
}
export async function tokenRequest(endpoint: string, body: Record<string, string>) {
  const id = process.env.SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID!, secret = process.env.SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_SECRET!;
  const response = await fetch(endpoint, {method: 'POST', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15000),
    headers: {'Content-Type': 'application/x-www-form-urlencoded', Authorization: 'Basic ' + Buffer.from(id + ':' + secret).toString('base64')},
    body: new URLSearchParams({...body, client_id: id})});
  const data = await response.json();
  if (!response.ok) {
    if (data.error === 'invalid_grant') throw new SessionExpired('Please sign in again.');
    throw new Error('Customer accounts are temporarily unavailable.');
  }
  if (typeof data.access_token !== 'string' || !data.access_token || !Number.isFinite(data.expires_in) || data.expires_in <= 0 || (data.refresh_token !== undefined && typeof data.refresh_token !== 'string')) throw new Error('Invalid token response.');
  return data as {access_token: string; refresh_token?: string; expires_in: number; id_token?: string};
}
const keySets = new Map<string, ReturnType<typeof createRemoteJWKSet>>();
export async function verifyIdentity(token: string, nonce: string, config: Discovery) {
  let keys = keySets.get(config.jwks_uri);
  if (!keys) {keys = createRemoteJWKSet(new URL(config.jwks_uri)); keySets.set(config.jwks_uri, keys);}
  const {payload} = await jwtVerify(token, keys, {issuer: config.issuer, audience: process.env.SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID, algorithms: ['RS256'], requiredClaims: ['sub', 'exp', 'iat', 'nonce'], clockTolerance: 5});
  if (payload.nonce !== nonce || !payload.sub || (Array.isArray(payload.aud) && payload.aud.length > 1 && payload.azp !== process.env.SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID)) throw new Error('Sign-in verification failed.');
  return payload.sub;
}
