import 'server-only';
import { cache } from 'react';
import data from '@/data/catalogue.json';
import mapping from '@/data/shopify-mapping.json';
import extraPhotos from '@/data/product-photos.json';
import merchandising from '@/data/merchandising.json';
import aliases from '@/data/catalogue-aliases.json';
import type { Catalogue, Product } from './types';
import { isShopify, collectionProducts, productByHandle } from './shopify';
import { pieceHandle, splitPieces } from './pieces';
import { matchesProduct } from './catalogue-identity';
import { withDetails } from './product-text';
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
const present=(product:Product)=>splitPieces(withDetails(withPhotos(product)));
/** Designs shown without a price until they are published in Shopify, which then replaces them. Only public fields are kept. */
function previews(published:Product[]):Product[] {
  const listed=new Set(published.flatMap(p=>[p.id,p.design?.id]));
  return merchandising.previewProductIds.flatMap(id=>{
    const p=(data as Catalogue).products.find(x=>x.id===id),shopify=(mapping.products as Record<string,{id:string;handle:string}>)[id];
    if(!p||!shopify||listed.has(shopify.id))return [];
    const {title,categoryIds,images,description,productType,weight,dimensions,availabilityStatus,createdAt}=withDetails(withPhotos(p));
    return [{id:shopify.id,handle:shopify.handle,title,categoryIds,images,description,productType,weight,dimensions,availabilityStatus,createdAt,
      material:null,price:null,compareAtPrice:null,variants:[],available:false,source:'local' as const,identityStatus:'PREVIEW',shopifyProductId:null,shopifyHandle:null}];
  });
}
export const getCatalogue = cache(async ():Promise<Catalogue> => {
  const local = data as Catalogue;
  if (!isShopify()) return presentation({...local,products:local.products.flatMap(present)});
  if((mapping as {store?:string}).store!==process.env.SHOPIFY_STORE_DOMAIN?.trim().toLowerCase())throw new Error('Shopify mappings do not match the configured store.');
  const configured=local.categories.filter(c=>(mapping.collections as Record<string,string|null>)[c.slug]);
  if(!configured.length) throw new Error('Shopify collections have not been connected yet.');
  const products = new Map<string,Product>();
  const results = await Promise.allSettled(configured.map(async c=>{
    const handle=(mapping.collections as Record<string,string|null>)[c.slug]!;
    const found=await collectionProducts(handle);
    for(const p of found){const old=products.get(p.id);products.set(p.id,{...p,categoryIds:[...new Set([...(old?.categoryIds||[]),c.id])]});}
    return {...c,image:found.flatMap(p=>splitPieces(withPhotos({...p,categoryIds:[c.id]}))).find(p=>p.categoryIds.includes(c.id)&&p.images.length)?.images[0]||c.image,productIds:found.map(p=>p.id),shopifyHandle:handle};
  }));
  const categories = results.flatMap((result, index) => {
    if (result.status === 'fulfilled') return [result.value];
    console.error('[catalogue] collection unavailable', configured[index].slug);
    return [];
  });
  if (!categories.length) throw new Error('Shopify collections are temporarily unavailable.');
  const published=[...products.values()].flatMap(present);
  return presentation({categories,products:[...published,...previews(published)],mode:'shopify'});
});
/** Shopify's search cannot see unpublished designs, so add the previews that match. */
export async function matchingPreviews(query:string) {
  if(!isShopify()||!previews([]).some(p=>matchesProduct(p,query)))return [];
  return (await getCatalogue()).products.filter(p=>p.identityStatus==='PREVIEW'&&matchesProduct(p,query));
}
export const getProduct=cache(async(handle:string)=>{
  const {products}=await getCatalogue();
  const lookup=async(name:string):Promise<Product[]>=>{
    const resolved=isShopify()?shopifyHandle(name):((aliases.handles as Record<string,string>)[name]||name);
    if(isShopify()){const fetched=await productByHandle(resolved);return fetched?present(fetched):products.filter(p=>p.identityStatus==='PREVIEW'&&p.handle===resolved);}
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
