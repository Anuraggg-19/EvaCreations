import { NextRequest, NextResponse } from 'next/server';
import { discovery, siteOrigin } from '@/lib/customer-account';
import { clearAccountCookies, destroySession, sessionCookie } from '@/lib/customer-session';
import { failure, privateResponse, sameOrigin } from '@/lib/request-security';
export async function POST(req: NextRequest) {
  try {
    sameOrigin(req);
    const session = await destroySession(req.cookies.get(sessionCookie)?.value);
    let target = new URL('/account', siteOrigin());
    if (session) {
      try {target = new URL((await discovery()).end_session_endpoint); target.searchParams.set('id_token_hint', session.id_token); target.searchParams.set('post_logout_redirect_uri', siteOrigin()+'/account');} catch { /* The local session has already been revoked. */ }
    }
    const response = req.headers.get('accept')?.includes('application/json')
      ? NextResponse.json({url: target.toString()}) : NextResponse.redirect(target,303);
    clearAccountCookies(response);
    // Discard the account-linked cart so another customer never inherits its checkout.
    response.cookies.delete('eva_cart');
    return privateResponse(response);
  } catch (error) {return failure(error, 'Sign-out could not be completed. Please retry.');}
}
