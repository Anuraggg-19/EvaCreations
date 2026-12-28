import 'server-only';
import { cache } from 'react';
import content from '@/data/product-content.json';
import data from '@/data/catalogue.json';
import mapping from '@/data/shopify-mapping.json';
import extraPhotos from '@/data/product-photos.json';
import merchandising from '@/data/merchandising.json';
import aliases from '@/data/catalogue-aliases.json';
import type { Catalogue, Product } from './types';
import { isShopify, collectionProducts, productByHandle } from './shopify';
import { pieceHandle, splitPieces } from './pieces';
import { shopifyHandle, verifiedProductMappings } from './shopify-identity';
// Extra photographs kept in the repo. They follow the main photograph, or lead when the first is marked `main`.
export function withPhotos(product:Product):Product {
  const localId=product.source==='shopify'
    ?Object.entries(mapping.products).find(([,p])=>p.id===product.id)?.[0]:product.id;
  const extra=(extraPhotos as Record<string,(Product['images'][number]&{main?:boolean})[]>)[localId||''];
  if(!extra)return product;
  const lead=extra[0].main?0:1;
  return {...product,images:[...product.images.slice(0,lead),...extra.map(({url,alt,width,height})=>({url,alt,width,height})),...product.images.slice(lead)]};
}
function presentation(catalogue:Catalogue):Catalogue {
  const localCovers=merchandising.categoryCovers as Record<string,string>;
  const productMappings=verifiedProductMappings();
  const covers=Object.fromEntries(Object.entries(localCovers).map(([category,id])=>[category,catalogue.mode==='shopify'?(productMappings[id]?.id||id):id]));
  return {...catalogue,categories:catalogue.categories.map(c=>({...c,image:(catalogue.mode==='local'?(aliases.categoryCoverImages as Record<string,typeof c.image>)[c.slug]:undefined)||catalogue.products.find(p=>p.id===covers[c.slug]&&p.categoryIds.includes(c.id))?.images[0]||c.image})).sort((a,b)=>Number(a.slug==='other')-Number(b.slug==='other'))};
}
export const getCatalogue = cache(async ():Promise<Catalogue> => {
  const local = data as Catalogue;
  if (!isShopify()) return presentation({...local,products:local.products.flatMap(p=>splitPieces(withPhotos({...p,
    description:content[p.id as keyof typeof content]?.description||p.description,
    weight:(p as Product & {provenance?:{weight:string}}).provenance?.weight})))});
  if((mapping as {store?:string}).store!==process.env.SHOPIFY_STORE_DOMAIN?.trim().toLowerCase())throw new Error('Shopify mappings do not match the configured store.');
  const configured=local.categories.filter(c=>(mapping.collections as Record<string,string|null>)[c.slug]);
  if(!configured.length) throw new Error('Shopify collections have not been connected yet.');
  const products = new Map<string,Product>();
  const results = await Promise.allSettled(configured.map(async c=>{
    const handle=(mapping.collections as Record<string,string|null>)[c.slug]!;
    const found=await collectionProducts(handle);
    for(const p of found){const old=products.get(p.id);products.set(p.id,{...p,categoryIds:[...new Set([...(old?.categoryIds||[]),c.id])]});}
    return {...c,image:found.flatMap(p=>splitPieces({...p,categoryIds:[c.id]})).find(p=>p.categoryIds.includes(c.id)&&p.images.length)?.images[0]||c.image,productIds:found.map(p=>p.id),shopifyHandle:handle};
  }));
  const categories = results.flatMap((result, index) => {
    if (result.status === 'fulfilled') return [result.value];
    console.error('[catalogue] collection unavailable', configured[index].slug);
    return [];
  });
  if (!categories.length) throw new Error('Shopify collections are temporarily unavailable.');
  return presentation({categories,products:[...products.values()].map(withPhotos).flatMap(splitPieces),mode:'shopify'});
});
export const getProduct=cache(async(handle:string)=>{
  const {products}=await getCatalogue();
  const lookup=async(name:string):Promise<Product[]>=>{
    const resolved=isShopify()?shopifyHandle(name):((aliases.handles as Record<string,string>)[name]||name);
    if(isShopify()){const fetched=await productByHandle(resolved);return fetched?splitPieces(withPhotos(fetched)):[];}
    const previewId=Object.entries(mapping.products).find(([,p])=>p.handle===resolved)?.[0];
    return products.filter(p=>[p.handle,p.design?.handle].includes(resolved)||(previewId&&[p.id,p.design?.id].includes(previewId)));
  };
  // A design's own handle leads to its first piece. A piece handle leads to that piece.
  const piece=pieceHandle(handle);
  const pieces=piece?await lookup(piece.base):[];
  const found=pieces.length>1?pieces:await lookup(handle);
  const item=(found.length>1&&found.find(p=>p.design?.kind===piece?.kind))||found[0];
  if(!item)return null;
  const find=(id?:string)=>products.find(p=>p.id===id);
  const match=found.find(p=>p!==item)||find(item.matchingProductId||item.matchingPiece?.id)||item.matchingPiece;
  const pendant=match?.categoryIds.includes('pendants')?match:item;
  const options=pendant.source==='shopify'&&pendant!==item&&!item.design?(await productByHandle(pendant.handle))?.chains:item.chains;
  return {...item,categoryIds:find(item.id)?.categoryIds||item.categoryIds,matchingPiece:match,
    chains:options||products.filter(p=>pendant.chainProductIds?.includes(p.id))};
});
