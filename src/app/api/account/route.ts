import { NextRequest, NextResponse } from 'next/server';
import { accountConfigured, discovery, SessionExpired } from '@/lib/customer-account';
import { clearAccountCookies, readSession, sessionCookie } from '@/lib/customer-session';
import { failure, limitRequest, privateResponse, RequestError } from '@/lib/request-security';
export async function GET(req: NextRequest) {
  if (!accountConfigured()) return privateResponse(NextResponse.json({configured:false, customer:null}));
  if (!req.cookies.get(sessionCookie)?.value) return privateResponse(NextResponse.json({configured:true, customer:null}));
  try {
    await limitRequest(req, 'account', 60, true);
    const session = await readSession(req);
    if (!session) return privateResponse(NextResponse.json({configured:true, customer:null}));
    const cursor = req.nextUrl.searchParams.get('after');
    if (cursor && cursor.length > 2048) throw new RequestError('Invalid page cursor.');
    const config = await discovery();
    const api = await fetch(config.graphql_api, {method:'POST', cache:'no-store', redirect:'error', signal:AbortSignal.timeout(15000),
      headers:{'Content-Type':'application/json', Authorization:session.access_token},
      body:JSON.stringify({query:'query Profile($after:String){customer{id displayName emailAddress{emailAddress} addresses(first:20){nodes{id formatted}pageInfo{hasNextPage}}orders(first:20,after:$after,reverse:true){nodes{id name processedAt financialStatus fulfillmentStatus statusPageUrl totalPrice{amount currencyCode}}pageInfo{hasNextPage endCursor}}}}',variables:{after:cursor}})});
    if (api.status === 401) throw new SessionExpired();
    const data = await api.json();
    if (!api.ok || data.errors?.length || !data.data?.customer) throw new Error('Account unavailable');
    return privateResponse(NextResponse.json({configured:true, customer:data.data.customer}));
  } catch (error) {
    if (error instanceof SessionExpired) {
      const response = privateResponse(NextResponse.json({configured:true, customer:null, error:'Please sign in again.'},{status:401})); clearAccountCookies(response); return response;
    }
    return failure(error, 'Your account is temporarily unavailable. Please retry.');
  }
}
