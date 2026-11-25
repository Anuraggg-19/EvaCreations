import data from '@/data/catalogue.json';
import mapping from '@/data/shopify-mapping.json';
import aliases from '@/data/catalogue-aliases.json';
type Mapping={store?:string;products:Record<string,{id:string;handle:string;designGroupId:string}>};
export function verifiedProductMappings(){
  const typed=mapping as Mapping;
  if(!typed.store||typed.store!==process.env.SHOPIFY_STORE_DOMAIN?.trim().toLowerCase())return {};
  return typed.products;
}
export function shopifySavedAliases(){
  const products=verifiedProductMappings(),result:Record<string,string>={};
  for(const [localId,product] of Object.entries(products))result[localId]=product.id;
  for(const [oldId,localId] of Object.entries(aliases.productIds))if(products[localId])result[oldId]=products[localId].id;
  return result;
}
export function shopifyHandle(handle:string){
  const canonical=(aliases.handles as Record<string,string>)[handle]||handle;
  const local=data.products.find(p=>p.handle===canonical);
  return (local&&verifiedProductMappings()[local.id]?.handle)||handle;
}
