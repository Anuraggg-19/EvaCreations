import content from '@/data/product-content.json';
import data from '@/data/catalogue.json';
import mapping from '@/data/shopify-mapping.json';
import type { Product } from './types';

type Text = { description?: string; pieces?: Partial<Record<'earrings' | 'pendant', string>> };
const texts = content as Record<string, Text>;
const labels = 'earrings|pendant(?: \\+ chain)?|(?:thumb )?toe rings?|rings?|mangalsutra|anklets?';
const listing = new RegExp(`^\\s*(?:(?:${labels})\\s*)?(?:(?:dimensions|earrings|pendant(?: \\+ chain)?):.*)?$`, 'i');

export function localIdOf(product: Product) {
  if (product.source === 'local' && data.products.some(p => p.id === product.id)) return product.id;
  return Object.entries(mapping.products).find(([, p]) => p.id === product.id)?.[0];
}
/** Shopify text that only repeats the product type and size. Those have their own sections on the page. */
export function writtenDescription(text: string) {
  return text.replace(/(\S)(?=Dimensions:|Pendant:|Earrings:|Pendant \+ chain:)/g, '$1\n').split('\n').filter(line => !listing.test(line)).join('\n').trim();
}
export const siteDescription = (localId: string | undefined, kind?: 'earrings' | 'pendant') => {
  const text = localId ? texts[localId] : undefined;
  return (kind ? text?.pieces?.[kind] : text?.description) || '';
};
/** Shopify leads. Anything it leaves empty is filled from the client's catalogue. */
export function withDetails(product: Product): Product {
  const localId = localIdOf(product), local = data.products.find(p => p.id === localId);
  if (!local) return product;
  return { ...product,
    description: writtenDescription(product.description) || siteDescription(localId),
    productType: product.productType || local.productType,
    dimensions: product.dimensions || local.dimensions,
    weight: product.weight || local.provenance?.weight || undefined };
}
