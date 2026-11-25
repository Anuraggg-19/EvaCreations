import { matchesProduct } from '@/lib/catalogue-identity';
import { NextRequest, NextResponse } from 'next/server';
import { getCatalogue } from '@/lib/catalogue';
import { isShopify, predictiveSearch } from '@/lib/shopify';
import { failure, limitRequest } from '@/lib/request-security';
export async function GET(request:NextRequest){
  const q=(request.nextUrl.searchParams.get('q')||'').trim().slice(0,100);
  if(q.length<2)return NextResponse.json({products:[]});
  try {
    await limitRequest(request,'search');
    const products=isShopify()?await predictiveSearch(q):(await getCatalogue()).products.filter(p=>matchesProduct(p,q)).slice(0,6);
    return NextResponse.json({products});
  }catch(error){return failure(error,'Search is temporarily unavailable.');}
}
