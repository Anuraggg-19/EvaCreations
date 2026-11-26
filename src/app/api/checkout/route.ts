import { NextRequest, NextResponse } from 'next/server';
import { fetchCart, identifyCart, isShopify } from '@/lib/shopify';
import { checkoutUrl } from '@/lib/commerce-config';
import { optionalSession, clearAccountCookies } from '@/lib/customer-session';
import { cartCookie } from '@/lib/cart-response';
import { buyerIp, failure, limitRequest, privateResponse, RequestError, sameOrigin } from '@/lib/request-security';
export async function POST(req: NextRequest) {
  try {
    sameOrigin(req);
    if (!isShopify()) throw new RequestError('Online ordering is not open yet.',503);
    await limitRequest(req,'checkout',20);
    const id=req.cookies.get(cartCookie)?.value;
    if (!id) throw new RequestError('Your bag is empty.',409);
    const ip=buyerIp(req), {session,expired}=await optionalSession(req);
    const current=await fetchCart(id,ip);
    if (!current?.totalQuantity) throw new RequestError('Your bag expired or is empty.',409);
    const cart=await identifyCart(id,session?.access_token||null,ip);
    const response=privateResponse(NextResponse.json({url:checkoutUrl(cart.checkoutUrl)}));
    if(expired)clearAccountCookies(response);
    return response;
  } catch(error) {
    return failure(error,'Checkout could not be opened. Please retry.');
  }
}
