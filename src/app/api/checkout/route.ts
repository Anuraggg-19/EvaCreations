import { NextRequest, NextResponse } from 'next/server';
import { fetchCart, identifyCart, isShopify } from '@/lib/shopify';
import { checkoutUrl } from '@/lib/commerce-config';
import { readSession, clearAccountCookies } from '@/lib/customer-session';
import { SessionExpired } from '@/lib/customer-account';
import { cartCookie } from '@/lib/cart-response';
import { buyerIp, failure, limitRequest, privateResponse, RequestError, sameOrigin } from '@/lib/request-security';
export async function POST(req: NextRequest) {
  try {
    sameOrigin(req);
    if (!isShopify()) throw new RequestError('Online ordering is not open yet.',503);
    await limitRequest(req,'checkout',20);
    const id=req.cookies.get(cartCookie)?.value;
    if (!id) throw new RequestError('Your bag is empty.',409);
    const ip=buyerIp(req), session=await readSession(req);
    const current=await fetchCart(id,ip);
    if (!current?.totalQuantity) throw new RequestError('Your bag expired or is empty.',409);
    const cart=await identifyCart(id,session?.access_token||null,ip);
    return privateResponse(NextResponse.json({url:checkoutUrl(cart.checkoutUrl)}));
  } catch(error) {
    if(error instanceof SessionExpired){const response=failure(new RequestError('Please sign in again before checkout.',401));clearAccountCookies(response);return response;}
    return failure(error,'Checkout could not be opened. Please retry.');
  }
}
