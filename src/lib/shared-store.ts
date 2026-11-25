import 'server-only';
import { createHash } from 'node:crypto';

export const sharedStoreConfigured = () => !!(process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN);
export function storeKey(kind: string, id: string) {
  const scope = createHash('sha256').update(`${process.env.SHOPIFY_STORE_DOMAIN}|${process.env.SITE_URL}`).digest('hex').slice(0, 16);
  return `eva:${scope}:${kind}:${createHash('sha256').update(id).digest('hex')}`;
}
/** Upstash-compatible Redis REST transport. No in-memory production fallback. */
export async function redis<T>(...command: (string | number)[]): Promise<T> {
  if (!sharedStoreConfigured()) throw new Error('Shared session storage is not configured.');
  const url = new URL(process.env.KV_REST_API_URL!);
  if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Shared storage requires HTTPS.');
  const response = await fetch(url, { method: 'POST', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(8000),
    headers: { Authorization: `Bearer ${process.env.KV_REST_API_TOKEN}`, 'Content-Type': 'application/json' }, body: JSON.stringify(command) });
  if (!response.ok) throw new Error('Session storage is temporarily unavailable.');
  const body = await response.json();
  if (body.error) throw new Error('Session storage could not complete the request.');
  return body.result as T;
}
