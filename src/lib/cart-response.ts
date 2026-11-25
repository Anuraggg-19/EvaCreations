import 'server-only';
import { NextResponse } from 'next/server';
import type { Cart, PublicCart } from './types';
import { privateResponse } from './request-security';
export const cartCookie = 'eva_cart';
export function publicCart(cart: Cart | null): PublicCart | null {
  if (!cart) return null;
  return {totalQuantity:cart.totalQuantity,cost:cart.cost,lines:cart.lines};
}
export function cartResponse(cart: Cart | null, id?: string) {
  const response = NextResponse.json({cart:publicCart(cart)});
  if (id !== undefined) response.cookies.set(cartCookie,id,{httpOnly:true,sameSite:'lax',secure:process.env.NODE_ENV==='production'||process.env.SITE_URL?.startsWith('https://'),path:'/',maxAge:id?864000:0});
  return privateResponse(response);
}
