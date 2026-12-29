import { matchesProduct } from '@/lib/catalogue-identity';
import { NextRequest, NextResponse } from 'next/server';
import { getCatalogue, matchingPreviews, withPhotos } from '@/lib/catalogue';
import { isShopify, predictiveSearch } from '@/lib/shopify';
import { matchesPieceQuery, splitPieces } from '@/lib/pieces';
import { failure, limitRequest } from '@/lib/request-security';
import type { Product } from '@/lib/types';
/** Only what the search dropdown shows. Never send catalogue internals (provenance, GST, weights, source paths) to the browser. */
const suggestion=(p:Product)=>({id:p.id,handle:p.handle,title:p.title,images:p.images.slice(0,1),price:p.price,availabilityStatus:p.availabilityStatus});
export async function GET(request:NextRequest){
  const q=(request.nextUrl.searchParams.get('q')||'').trim().slice(0,100);
  if(q.length<2)return NextResponse.json({products:[]});
  try {
    await limitRequest(request,'search');
    const products=isShopify()?[...(await predictiveSearch(q)).map(withPhotos).flatMap(splitPieces),...await matchingPreviews(q)]:(await getCatalogue()).products.filter(p=>matchesProduct(p,q));
    return NextResponse.json({products:products.filter(p=>matchesPieceQuery(p,q)).slice(0,6).map(suggestion)});
  }catch(error){return failure(error,'Search is temporarily unavailable.');}
}
