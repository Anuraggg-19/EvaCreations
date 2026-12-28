import { NextRequest } from 'next/server';
import { fetchCart, isShopify, mutateCart, identifyCart } from '@/lib/shopify';
import { cartCookie, cartResponse } from '@/lib/cart-response';
import { clearAccountCookies, optionalSession } from '@/lib/customer-session';
import { buyerIp, failure, limitRequest, readJson, RequestError, sameOrigin } from '@/lib/request-security';
export async function GET(req: NextRequest) {
  if (!isShopify()) return cartResponse(null);
  try {
    await limitRequest(req,'cart-read');
    const id=req.cookies.get(cartCookie)?.value;
    if(!id)return cartResponse(null);
    const cart=await fetchCart(id,buyerIp(req));
    return cartResponse(cart,cart?undefined:'');
  } catch(error){return failure(error,'Your bag could not be loaded. Please retry.');}
}
export async function POST(req: NextRequest) {
  if(!isShopify())return failure(new RequestError('Online ordering is not open yet.',503));
  try {
    sameOrigin(req);
    await limitRequest(req,'cart-write',40);
    const {action,merchandiseId,lineId,quantity=1,lines}=await readJson(req);
    if(typeof action!=='string'||!['add','update','remove'].includes(action)||typeof quantity!=='number'||!Number.isInteger(quantity)||quantity<1||quantity>99)throw new RequestError('Choose a valid bag action and quantity from 1 to 99.');
    if(lines!==undefined){
      if(action!=='add'||merchandiseId!==undefined||!Array.isArray(lines)||lines.length<1||lines.length>3||
        lines.some(line=>!line||typeof line.merchandiseId!=='string'||!/^gid:\/\/shopify\/ProductVariant\/\d+$/.test(line.merchandiseId)||!Number.isInteger(line.quantity)||line.quantity<1||line.quantity>99))
        throw new RequestError('Choose one to three valid items.');
    }
    if(action==='add'&&lines===undefined&&(typeof merchandiseId!=='string'||!/^gid:\/\/shopify\/ProductVariant\/\d+$/.test(merchandiseId)))throw new RequestError('Choose an available product option.');
    if(action!=='add'&&(typeof lineId!=='string'||!lineId.startsWith('gid://shopify/CartLine/')))throw new RequestError('Invalid bag item.');
    const ip=buyerIp(req), {session,expired}=await optionalSession(req);
    let id=req.cookies.get(cartCookie)?.value||null;
    if(id&&!(await fetchCart(id,ip)))id=null;
    if(!id&&action!=='add'){const response=failure(new RequestError('Your bag expired. Please add your pieces again.',409));response.cookies.delete(cartCookie);return response;}
    if(id)await identifyCart(id,session?.access_token||null,ip);
    const cart=await mutateCart(action,id,merchandiseId as string|undefined,lineId as string|undefined,quantity,ip,session?.access_token,Array.isArray(lines)?lines.map(({merchandiseId,quantity})=>({merchandiseId,quantity})):undefined);
    const response=cartResponse(cart,cart.id);
    if(expired)clearAccountCookies(response);
    return response;
  }catch(error){
    return failure(error,'Your bag could not be updated. Check availability and try again.');
  }
}
