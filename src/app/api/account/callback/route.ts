import { NextRequest, NextResponse } from 'next/server';
import { discovery, siteOrigin, tokenRequest, verifyIdentity } from '@/lib/customer-account';
import { consumeOAuth, createSession, destroySession, oauthCookie, sessionCookie, setOpaqueCookie } from '@/lib/customer-session';
import { limitRequest, privateResponse } from '@/lib/request-security';
export async function GET(req: NextRequest) {
  try {
    await limitRequest(req, 'callback', 30);
    const value = req.cookies.get(oauthCookie)?.value; if (!value) throw new Error('Missing state');
    const session = await consumeOAuth(value), state = req.nextUrl.searchParams.get('state'), code = req.nextUrl.searchParams.get('code');
    if (!code || state !== session.state || req.nextUrl.searchParams.has('error')) throw new Error('Invalid state');
    const config = await discovery(), result = await tokenRequest(config.token_endpoint, {grant_type:'authorization_code', code, redirect_uri:session.redirect, code_verifier:session.verifier});
    if (!result.id_token) throw new Error('Missing identity');
    const sub = await verifyIdentity(result.id_token, session.nonce, config);
    await destroySession(req.cookies.get(sessionCookie)?.value);
    const id = await createSession({access_token:result.access_token, refresh_token:result.refresh_token, expires_at:Date.now()+result.expires_in*1000, sub, id_token:result.id_token});
    const response = NextResponse.redirect(new URL('/account', siteOrigin()));
    setOpaqueCookie(response, sessionCookie, id); response.cookies.delete(oauthCookie);
    response.cookies.delete('eva_account'); response.cookies.delete('eva_identity');
    return privateResponse(response);
  } catch {
    const response = NextResponse.redirect(new URL('/account?status=error', siteOrigin())); response.cookies.delete(oauthCookie);
    return privateResponse(response);
  }
}
