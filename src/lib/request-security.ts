import 'server-only';
import { isIP } from 'node:net';
import { NextResponse, type NextRequest } from 'next/server';
import { siteOrigin } from './commerce-config';
import { redis, storeKey } from './shared-store';

export class RequestError extends Error { constructor(message: string, public status = 400) { super(message); } }
export function privateResponse<T extends Response>(response: T): T {
  response.headers.set('Cache-Control', 'private, no-store, max-age=0');
  response.headers.set('Pragma', 'no-cache');
  return response;
}
export function failure(error: unknown, message = 'The service is temporarily unavailable. Please retry.') {
  const status = error instanceof RequestError ? error.status : 503;
  const response = NextResponse.json({error: error instanceof RequestError ? error.message : message}, {status});
  if (status === 429) response.headers.set('Retry-After', '60');
  return privateResponse(response);
}
export function sameOrigin(req: Request) {
  if (req.headers.get('origin') !== siteOrigin() || req.headers.get('sec-fetch-site') === 'cross-site') throw new RequestError('Invalid request origin.', 403);
}
export async function readJson(req: Request, limit = 8192): Promise<Record<string, unknown>> {
  if (req.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') throw new RequestError('JSON content is required.', 415);
  if (Number(req.headers.get('content-length') || 0) > limit) throw new RequestError('Request is too large.', 413);
  const reader = req.body?.getReader(); if (!reader) throw new RequestError('Request body is required.');
  let total = 0; const chunks: Uint8Array[] = [];
  try { for (;;) { const {done, value} = await reader.read(); if (done) break; total += value.length; if (total > limit) { await reader.cancel(); throw new RequestError('Request is too large.', 413); } chunks.push(value); } }
  finally { reader.releaseLock(); }
  try { const data = JSON.parse(Buffer.concat(chunks).toString('utf8')); if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error(); return data; }
  catch { throw new RequestError('Invalid JSON body.'); }
}
export function buyerIp(req: Request) {
  // Configure only a header overwritten by the trusted ingress. Never blindly trust X-Forwarded-For.
  const header = process.env.TRUSTED_BUYER_IP_HEADER;
  if (!header) return undefined;
  const ip = req.headers.get(header)?.trim();
  if (!ip || !isIP(ip)) throw new RequestError('A valid buyer IP is required.', 400);
  return ip;
}
export async function limitRequest(req: NextRequest, route: string, max = 60, required = false) {
  if (!required && process.env.COMMERCE_PROVIDER !== 'shopify') return;
  const identity = buyerIp(req) || 'shared-unconfigured-ingress';
  const key = storeKey('rate', `${route}:${identity}:${Math.floor(Date.now()/60000)}`);
  const count = await redis<number>('EVAL', "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],120) end; return n", 1, key);
  if (count > max) throw new RequestError('Too many requests. Please try again shortly.', 429);
}
