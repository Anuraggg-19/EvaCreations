import { NextRequest, NextResponse } from 'next/server';
import { randomBytes, createHash } from 'node:crypto';
import { accountConfigured, discovery, siteOrigin } from '@/lib/customer-account';
import { saveOAuth, setOpaqueCookie, oauthCookie } from '@/lib/customer-session';
import { limitRequest, privateResponse } from '@/lib/request-security';
export async function GET(req: NextRequest) {
  try {
    if (!accountConfigured()) return privateResponse(NextResponse.redirect(new URL('/account?status=unavailable', siteOrigin())));
    // Authentication remains protected even while the catalogue is in local preview mode.
    await limitRequest(req, 'login', 15, true);
    const config = await discovery(), state = randomBytes(32).toString('base64url'), nonce = randomBytes(32).toString('base64url'), verifier = randomBytes(48).toString('base64url');
    const redirect = siteOrigin() + '/api/account/callback';
    const url = new URL(config.authorization_endpoint);
    Object.entries({client_id: process.env.SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID!, response_type: 'code', scope: 'openid email customer-account-api:full', redirect_uri: redirect, state, nonce, code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256'}).forEach(([k,v]) => url.searchParams.set(k,v));
    const id = await saveOAuth({state, nonce, verifier, redirect, expires: Date.now()+600000});
    const response = NextResponse.redirect(url); setOpaqueCookie(response, oauthCookie, id, 600);
    return privateResponse(response);
  } catch {return privateResponse(NextResponse.redirect(new URL('/account?status=error', siteOrigin())));}
}
