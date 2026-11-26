import { NextRequest, NextResponse } from 'next/server';
import { accountConfigured, SessionExpired } from '@/lib/customer-account';
import { clearAccountCookies, readSession, sessionCookie } from '@/lib/customer-session';
import { failure, limitRequest, privateResponse } from '@/lib/request-security';

/** Header status only: never fetch or expose customer details, orders or tokens. */
export async function GET(req: NextRequest) {
  const response = () => privateResponse(NextResponse.json({authenticated: false}));
  if (!accountConfigured() || !req.cookies.get(sessionCookie)?.value) return response();
  try {
    await limitRequest(req, 'account-session', 120, true);
    const session = await readSession(req);
    return privateResponse(NextResponse.json({authenticated: !!session}));
  } catch (error) {
    if (error instanceof SessionExpired) {
      const result = response();
      clearAccountCookies(result);
      return result;
    }
    return failure(error, 'Account status is temporarily unavailable.');
  }
}
