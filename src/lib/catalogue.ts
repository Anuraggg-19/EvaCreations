import 'server-only';
import { cache } from 'react';
import data from '@/data/catalogue.json';
import mapping from '@/data/shopify-mapping.json';
import merchandising from '@/data/merchandising.json';
import aliases from '@/data/catalogue-aliases.json';
import type { Catalogue, Product } from './types';
import { isShopify, collectionProducts, productByHandle } from './shopify';
import { shopifyHandle, verifiedProductMappings } from './shopify-identity';
function presentation(catalogue:Catalogue):Catalogue {
  const localCovers=merchandising.categoryCovers as Record<string,string>;
  const productMappings=verifiedProductMappings();
  const covers=Object.fromEntries(Object.entries(localCovers).map(([category,id])=>[category,catalogue.mode==='shopify'?(productMappings[id]?.id||id):id]));
  return {...catalogue,categories:catalogue.categories.map(c=>({...c,image:(catalogue.mode==='local'?(aliases.categoryCoverImages as Record<string,typeof c.image>)[c.slug]:undefined)||catalogue.products.find(p=>p.id===covers[c.slug]&&p.categoryIds.includes(c.id))?.images[0]||c.image})).sort((a,b)=>Number(a.slug==='other')-Number(b.slug==='other'))};
}
export const getCatalogue = cache(async ():Promise<Catalogue> => {
  const local = data as Catalogue;
  if (!isShopify()) return presentation(local);
  if((mapping as {store?:string}).store!==process.env.SHOPIFY_STORE_DOMAIN?.trim().toLowerCase())throw new Error('Shopify mappings do not match the configured store.');
  const configured=local.categories.filter(c=>(mapping.collections as Record<string,string|null>)[c.slug]);
  if(!configured.length) throw new Error('Shopify collections have not been connected yet.');
  const products = new Map<string,Product>();
  const results = await Promise.allSettled(configured.map(async c=>{
    const handle=(mapping.collections as Record<string,string|null>)[c.slug]!;
    const found=await collectionProducts(handle);
    for(const p of found){const old=products.get(p.id);products.set(p.id,{...p,categoryIds:[...new Set([...(old?.categoryIds||[]),c.id])]});}
    return {...c,image:found.find(p=>p.images.length)?.images[0]||c.image,productIds:found.map(p=>p.id),shopifyHandle:handle};
  }));
  const categories = results.flatMap((result, index) => {
    if (result.status === 'fulfilled') return [result.value];
    console.error('[catalogue] collection unavailable', configured[index].slug);
    return [];
  });
  if (!categories.length) throw new Error('Shopify collections are temporarily unavailable.');
  return presentation({categories,products:[...products.values()],mode:'shopify'});
});
export const getProduct=cache(async(handle:string)=>{
  const resolved=isShopify()?shopifyHandle(handle):((aliases.handles as Record<string,string>)[handle]||handle);
  const local=(await getCatalogue()).products.find(p=>p.handle===resolved);
  return local||(isShopify()?await productByHandle(resolved):null);
});
