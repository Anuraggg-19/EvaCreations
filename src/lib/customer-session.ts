import 'server-only';
import { randomBytes } from 'node:crypto';
import type { NextRequest, NextResponse } from 'next/server';
import { discovery, seal, unseal, SessionExpired, tokenRequest, type Tokens } from './customer-account';
import { redis, storeKey } from './shared-store';
export const sessionCookie = 'eva_session', oauthCookie = 'eva_oauth';
const idleSeconds = 86400, absoluteSeconds = 604800;
type Session = Tokens & {sub: string; id_token: string; absolute_expires: number};
export type OAuthState = {state: string; nonce: string; verifier: string; redirect: string; expires: number};
const validId = (id: string) => /^[A-Za-z0-9_-]{43}$/.test(id);
export function setOpaqueCookie(response: NextResponse, name: string, value: string, maxAge = absoluteSeconds) {
  response.cookies.set(name, value, {httpOnly: true, secure: process.env.NODE_ENV === 'production' || process.env.SITE_URL?.startsWith('https://'), sameSite: 'lax', path: '/', maxAge});
}
export function clearAccountCookies(response: NextResponse) {
  for (const name of [sessionCookie, oauthCookie, 'eva_account', 'eva_identity']) response.cookies.delete(name);
}
export async function saveOAuth(value: OAuthState) {
  const id = randomBytes(32).toString('base64url');
  if (await redis('SET', storeKey('oauth', id), seal(value), 'EX', 600, 'NX') !== 'OK') throw new Error('Sign-in could not be started.');
  return id;
}
export async function consumeOAuth(id: string): Promise<OAuthState> {
  if (!validId(id)) throw new SessionExpired();
  const raw = await redis<string | null>('GETDEL', storeKey('oauth', id));
  if (!raw) throw new SessionExpired();
  const value = unseal<OAuthState>(raw);
  if (value.expires < Date.now()) throw new SessionExpired();
  return value;
}
export async function createSession(value: Tokens & {sub: string; id_token: string}) {
  const id = randomBytes(32).toString('base64url');
  if (await redis('SET', storeKey('session', id), seal({...value, absolute_expires: Date.now() + absoluteSeconds * 1000}), 'EX', idleSeconds, 'NX') !== 'OK') throw new Error('Account session could not be saved.');
  return id;
}
export async function destroySession(id?: string) {
  if (!id || !validId(id)) return null;
  const raw = await redis<string | null>('GETDEL', storeKey('session', id));
  return raw ? unseal<Session>(raw) : null;
}
function decode(raw: string | null) {
  if (!raw) throw new SessionExpired();
  let value: Session;
  try {value = unseal<Session>(raw);} catch {throw new SessionExpired();}
  if (value.absolute_expires <= Date.now()) throw new SessionExpired();
  return value;
}
const ttl = (session: Session) => Math.max(1, Math.min(idleSeconds, Math.floor((session.absolute_expires - Date.now()) / 1000)));
/** Expiry permits guest shopping; infrastructure failures must still fail closed. */
export async function optionalSession(req: NextRequest) {
  try { return {session: await readSession(req), expired: false}; }
  catch (error) {
    if (error instanceof SessionExpired) return {session: null, expired: true};
    throw error;
  }
}
export async function readSession(req: NextRequest): Promise<Session | null> {
  const id = req.cookies.get(sessionCookie)?.value;
  if (!id) return null;
  if (!validId(id)) throw new SessionExpired();
  const key = storeKey('session', id);
  let raw = await redis<string | null>('GET', key), session = decode(raw);
  if (session.expires_at > Date.now() + 60000) {
    const alive = await redis<number>('EVAL', "if redis.call('GET',KEYS[1])==ARGV[1] then return redis.call('EXPIRE',KEYS[1],ARGV[2]) end return 0", 1, key, raw!, ttl(session));
    if (!alive) throw new SessionExpired();
    return session;
  }
  const lock = storeKey('refresh', id), owner = randomBytes(16).toString('hex');
  let acquired = false;
  for (let attempt = 0; attempt < 20; attempt++) {
    if (await redis('SET', lock, owner, 'PX', 90000, 'NX')) {acquired = true; break;}
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  if (!acquired) throw new Error('Account refresh is busy. Please retry.');
  try {
    raw = await redis<string | null>('GET', key); session = decode(raw);
    if (session.expires_at > Date.now() + 60000) return session;
    if (!session.refresh_token) {await redis('DEL', key); throw new SessionExpired();}
    let result;
    try {result = await tokenRequest((await discovery()).token_endpoint, {grant_type: 'refresh_token', refresh_token: session.refresh_token});}
    catch (error) {if (error instanceof SessionExpired) await redis('DEL', key); throw error;}
    const updated: Session = {...session, access_token: result.access_token, refresh_token: result.refresh_token || session.refresh_token, expires_at: Date.now() + result.expires_in * 1000};
    const saved = await redis<number>('EVAL', "if redis.call('GET',KEYS[1])==ARGV[1] then redis.call('SET',KEYS[1],ARGV[2],'EX',ARGV[3]); return 1 end return 0", 1, key, raw!, seal(updated), ttl(updated));
    if (!saved) throw new SessionExpired();
    return updated;
  } finally {await redis('EVAL', "if redis.call('GET',KEYS[1])==ARGV[1] then return redis.call('DEL',KEYS[1]) end return 0", 1, lock, owner);}
}
