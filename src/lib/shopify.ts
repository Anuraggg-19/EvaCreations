import 'server-only';
import type { Cart, Product } from './types';

export const isShopify = () => process.env.COMMERCE_PROVIDER === 'shopify';
function connection() {
  const domain = process.env.SHOPIFY_STORE_DOMAIN || '';
  if (!/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/i.test(domain)) throw new Error('Shopify store domain is not configured.');
  const version = process.env.SHOPIFY_API_VERSION || '2026-10';
  if (!/^\d{4}-(01|04|07|10)$/.test(version)) throw new Error('Invalid Shopify API version.');
  const token = process.env.SHOPIFY_STOREFRONT_PRIVATE_TOKEN || process.env.SHOPIFY_STOREFRONT_PUBLIC_TOKEN;
  if (!token) throw new Error('Shopify Storefront access is not configured.');
  return { domain, version, token };
}
export async function graphql<T>(query: string, variables: Record<string, unknown> = {}, buyerIp?: string): Promise<T> {
  const { domain, version, token } = connection();
  const response = await fetch(`https://${domain}/api/${version}/graphql.json`, {
    method: 'POST', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15000),
    headers: { 'Content-Type': 'application/json',
      [process.env.SHOPIFY_STOREFRONT_PRIVATE_TOKEN ? 'Shopify-Storefront-Private-Token' : 'X-Shopify-Storefront-Access-Token']: token,
      ...(buyerIp ? { 'Shopify-Storefront-Buyer-IP': buyerIp } : {}) },
    body: JSON.stringify({ query, variables }),
  });
  const operation = /(?:query|mutation)\s+(\w+)/.exec(query)?.[1] || 'anonymous';
  if (!response.ok) {
    console.error('[shopify]', operation, 'HTTP', response.status);
    throw new Error('The shop is temporarily unavailable. Please try again.');
  }
  const result = await response.json();
  if (result.errors?.length || !result.data) {
    const codes = result.errors?.map((e: {extensions?: {code?: string}}) => {
      const code = e.extensions?.code || '';
      return /^[A-Z_]{1,64}$/.test(code) ? code : 'GRAPHQL_ERROR';
    });
    console.error('[shopify]', operation, response.status, codes);
    throw new Error('The shop could not complete this request. Please try again.');
  }
  return result.data as T;
}
export const productFields = `id handle title description createdAt availableForSale
  images(first:20){nodes{url altText width height}}
  priceRange{minVariantPrice{amount currencyCode}}
  variants(first:100){nodes{id title availableForSale price{amount currencyCode} compareAtPrice{amount currencyCode} selectedOptions{name value}} pageInfo{hasNextPage}}`;
type ShopifyProduct = { id:string; handle:string; title:string; description:string; createdAt:string; availableForSale:boolean; images:{nodes:{url:string;altText:string|null;width:number;height:number}[]}; priceRange:{minVariantPrice:Product['price']}; variants:{nodes:Product['variants'];pageInfo:{hasNextPage:boolean}} };
/** The first import put the raw dark-cloth photographs in Shopify. They are the only imported files that are not square. */
export const retiredPhoto=(url:string,width?:number|null,height?:number|null)=>
  /\/eva-[0-9a-f-]{36}-[0-9a-f]{64}\.\w+(?:\?|$)/.test(url)&&!!width&&!!height&&width!==height;
export function normaliseProduct(p: ShopifyProduct, categoryIds: string[] = []): Product {
  if (p.variants.pageInfo.hasNextPage) throw new Error('This product has more variants than the configured storefront limit.');
  return { id:p.id,handle:p.handle,title:p.title,description:p.description,createdAt:p.createdAt,available:p.availableForSale,
    images:p.images.nodes.filter(i=>!retiredPhoto(i.url,i.width,i.height)).map(i=>({url:i.url,alt:i.altText||p.title,width:i.width||1000,height:i.height||1000})),
    price:p.priceRange.minVariantPrice,compareAtPrice:null,variants:p.variants.nodes,categoryIds,material:null,dimensions:null,
    source:'shopify',identityStatus:'SHOPIFY',shopifyProductId:p.id,shopifyHandle:p.handle };
}
export async function collectionProducts(handle:string): Promise<Product[]> {
  const products:Product[]=[]; let cursor:string|null=null;
  for (let page=0;page<100;page++) {
    const data: {collection:{products:{nodes:ShopifyProduct[];pageInfo:{hasNextPage:boolean;endCursor:string}}}|null} = await graphql(`query Collection($handle:String!,$cursor:String){collection(handle:$handle){products(first:100,after:$cursor){nodes{${productFields}}pageInfo{hasNextPage endCursor}}}}`,{handle,cursor});
    if (!data.collection) throw new Error(`The mapped collection "${handle}" is unavailable.`);
    products.push(...data.collection.products.nodes.map(p=>normaliseProduct(p)));
    if (!data.collection.products.pageInfo.hasNextPage) return products;
    cursor=data.collection.products.pageInfo.endCursor;
  }
  throw new Error('Catalogue exceeds the configured pagination limit.');
}
export async function predictiveSearch(query:string):Promise<Product[]> {
  const data = await graphql<{predictiveSearch:{products:ShopifyProduct[]}}>(`query Search($query:String!){predictiveSearch(query:$query,types:[PRODUCT],limit:6){products{${productFields}}}}`,{query});
  return data.predictiveSearch.products.map(p=>normaliseProduct(p));
}
export async function productByHandle(handle:string):Promise<Product|null> {
  type Details = ShopifyProduct & {
    productType:string;
    specs:({key:string;value:string}|null)[];
    matching:{reference:ShopifyProduct|null}|null;
    chains:{references:{nodes:ShopifyProduct[]}|null}|null;
  };
  const {product:p}=await graphql<{product:Details|null}>(`query Product($handle:String!){product(handle:$handle){
    ${productFields} productType
    specs:metafields(identifiers:[{namespace:"custom",key:"metal"},{namespace:"custom",key:"weight_g"},{namespace:"custom",key:"dimensions"},{namespace:"custom",key:"chain_length"},{namespace:"custom",key:"fit"}]){key value}
    matching:metafield(namespace:"custom",key:"matching_piece"){reference{... on Product{${productFields}}}}
    chains:metafield(namespace:"custom",key:"chain_options"){references(first:10){nodes{... on Product{${productFields}}}}}
  }}`,{handle});
  if(!p)return null;
  const fields=Object.fromEntries(p.specs.flatMap(f=>f?[[f.key,f.value]]:[]));
  const description=p.description.replace(/(\S)(?=Dimensions:|Pendant:|Earrings:|Pendant \+ chain:)/g,'$1\n');
  return {...normaliseProduct(p),description,productType:p.productType,material:fields.metal,weight:fields.weight_g,
    dimensions:fields.dimensions,chainLength:fields.chain_length,fit:fields.fit,
    matchingPiece:p.matching?.reference?normaliseProduct(p.matching.reference):undefined,
    chains:p.chains?.references?.nodes.map(c=>normaliseProduct(c))};
}
export async function searchProducts(query:string):Promise<Product[]> {
  const products:Product[]=[];let cursor:string|null=null;
  for(let page=0;page<100;page++){
    const data:{search:{nodes:ShopifyProduct[];pageInfo:{hasNextPage:boolean;endCursor:string}}}=await graphql(`query Results($query:String!,$cursor:String){search(query:$query,types:[PRODUCT],first:100,after:$cursor){nodes{... on Product{${productFields}}}pageInfo{hasNextPage endCursor}}}`,{query,cursor});
    products.push(...data.search.nodes.map(p=>normaliseProduct(p)));
    if(!data.search.pageInfo.hasNextPage)return products;
    cursor=data.search.pageInfo.endCursor;
  }
  throw new Error('Search exceeds the configured pagination limit. Please narrow your search.');
}
const cartLineFields=`id quantity cost{totalAmount{amount currencyCode}}merchandise{... on ProductVariant{id title price{amount currencyCode}image{url altText}product{title handle}}}`;
export const cartFields = `id checkoutUrl totalQuantity cost{subtotalAmount{amount currencyCode}totalAmount{amount currencyCode}}
 lines(first:100){nodes{${cartLineFields}}pageInfo{hasNextPage endCursor}}`;
type CartPage=Cart & {lines:Cart['lines'] & {pageInfo:{hasNextPage:boolean;endCursor:string}}};
async function completeCart(cart:CartPage|null,buyerIp?:string):Promise<Cart|null>{
  if(!cart)return null;
  const nodes=[...cart.lines.nodes];let info=cart.lines.pageInfo;
  for(let page=0;info.hasNextPage&&page<100;page++){
    const data=await graphql<{cart:{lines:CartPage['lines']}|null}>(`query CartLines($id:ID!,$after:String!){cart(id:$id){lines(first:100,after:$after){nodes{${cartLineFields}}pageInfo{hasNextPage endCursor}}}}`,{id:cart.id,after:info.endCursor},buyerIp);
    if(!data.cart)throw new Error('Your bag expired. Please refresh.');
    nodes.push(...data.cart.lines.nodes);info=data.cart.lines.pageInfo;
  }
  if(info.hasNextPage)throw new Error('Your bag exceeds the supported size.');
  return {...cart,lines:{nodes}};
}
export async function fetchCart(id:string,buyerIp?:string) {
  return completeCart((await graphql<{cart:CartPage|null}>(`query Cart($id:ID!){cart(id:$id){${cartFields}}}`,{id},buyerIp)).cart,buyerIp);
}
export async function identifyCart(id: string, accessToken: string | null, buyerIp?: string) {
  const data = await graphql<{cartBuyerIdentityUpdate:{cart:CartPage|null;userErrors:{message:string}[]}}>(
    'mutation Identity($id:ID!,$identity:CartBuyerIdentityInput!){cartBuyerIdentityUpdate(cartId:$id,buyerIdentity:$identity){cart{'+cartFields+'}userErrors{message}}}',
    {id,identity:{customerAccessToken:accessToken}},buyerIp);
  if (data.cartBuyerIdentityUpdate.userErrors.length || !data.cartBuyerIdentityUpdate.cart) throw new Error('Your checkout identity could not be updated.');
  return (await completeCart(data.cartBuyerIdentityUpdate.cart,buyerIp))!;
}
export async function mutateCart(action:string,id:string|null,merchandiseId:string|undefined,lineId:string|undefined,quantity:number,buyerIp?:string,customerAccessToken?:string|null,lines?:{merchandiseId:string;quantity:number}[]) {
  let operation:string,query:string,variables:Record<string,unknown>;
  if (action==='add'&&!id) {
    operation='cartCreate'; query=`mutation Create($input:CartInput!){cartCreate(input:$input){cart{${cartFields}}userErrors{message}}}`;
    variables={input:{lines:lines??[{merchandiseId,quantity}],...(customerAccessToken?{buyerIdentity:{customerAccessToken}}:{})}};
  } else if (action==='add') {
    operation='cartLinesAdd';query=`mutation Add($id:ID!,$lines:[CartLineInput!]!){cartLinesAdd(cartId:$id,lines:$lines){cart{${cartFields}}userErrors{message}}}`;variables={id,lines:lines??[{merchandiseId,quantity}]};
  } else if (action==='update') {
    operation='cartLinesUpdate';query=`mutation Update($id:ID!,$lines:[CartLineUpdateInput!]!){cartLinesUpdate(cartId:$id,lines:$lines){cart{${cartFields}}userErrors{message}}}`;variables={id,lines:[{id:lineId,quantity}]};
  } else {
    operation='cartLinesRemove';query=`mutation Remove($id:ID!,$lines:[ID!]!){cartLinesRemove(cartId:$id,lineIds:$lines){cart{${cartFields}}userErrors{message}}}`;variables={id,lines:[lineId]};
  }
  const result=await graphql<Record<string,{cart:CartPage|null;userErrors:{message:string}[]}>>(query,variables,buyerIp);
  if(result[operation].userErrors.length) throw new Error(result[operation].userErrors.map(e=>e.message).join(' '));
  if(!result[operation].cart) throw new Error('Your bag could not be updated.');
  return (await completeCart(result[operation].cart!,buyerIp))!;
}
