import { siteDescription, writtenDescription } from './product-text';
import pieces from '@/data/product-pieces.json';
import extraPhotos from '@/data/product-photos.json';
import data from '@/data/catalogue.json';
import mapping from '@/data/shopify-mapping.json';
import type { CatalogueOption, Photo, Product } from './types';

/*
 * A design sold as earrings and a pendant is one product with two options in Shopify.
 * The storefront lists each option as its own item, so no category or gallery mixes the two.
 * src/data/product-pieces.json holds the photographs that show one piece only.
 */
export type PieceKind = 'earrings' | 'pendant';
const kinds: PieceKind[] = ['earrings', 'pendant'];
const photos = pieces as Record<string, Record<PieceKind, Photo[]>>;
const optionKind = (title: string): PieceKind | undefined =>
  /^earrings$/i.test(title.trim()) ? 'earrings' : /^pendant(?:\s*\+\s*chain)?$/i.test(title.trim()) ? 'pendant' : undefined;
const localIdFor = (key: string, field: 'id' | 'handle') =>
  Object.entries(mapping.products).find(([, p]) => p[field] === key)?.[0];

/** Shopify text covers both options, so keep only what describes this piece. */
function pieceDescription(text: string, kind: PieceKind) {
  const own = writtenDescription(text);
  return (kind === 'earrings' ? /\bpendants?\b/i : /\bearrings?\b/i).test(own) ? '' : own;
}

export function splitPieces(product: Product): Product[] {
  const localId = product.source === 'shopify' ? localIdFor(product.id, 'id') : product.id;
  const gallery = localId ? photos[localId] : undefined;
  if (!gallery || product.design) return [product];
  const options = (data.products.find(p => p.id === localId)?.catalogueOptions || []) as unknown as (CatalogueOption & { weight?: string })[];
  const split = options.flatMap(option => {
    const kind = optionKind(option.label);
    const variant = product.variants.find(v => optionKind(v.title) === kind);
    if (!kind || (product.source === 'shopify' && !variant)) return [];
    const piece: Product = { ...product,
      id: `${product.id}-${kind}`, handle: `${product.handle}-${kind}`,
      title: `${product.title} ${kind === 'earrings' ? 'Earrings' : 'Pendant'}`,
      design: { id: product.id, handle: product.handle, title: product.title, kind },
      categoryIds: [kind === 'earrings' ? 'earrings' : product.categoryIds.find(id => id !== 'earrings') || option.categoryId],
      images: gallery[kind], description: pieceDescription(product.description, kind) || siteDescription(localId, kind),
      productType: kind === 'earrings' ? 'Earrings' : option.label, dimensions: option.dimensions,
      weight: option.weight, price: variant?.price || option.price,
      available: variant ? variant.availableForSale : product.available,
      variants: variant ? [variant] : [], catalogueOptions: undefined,
      searchAliases: product.searchAliases?.filter(a => a.toLowerCase().startsWith(kind)) };
    return [piece];
  });
  return split.length === 2 ? split : [product];
}

/** Splits "scalloped-moon-earrings" into its design and piece. */
export function pieceHandle(handle: string): { base: string; kind: PieceKind } | null {
  const kind = kinds.find(k => handle.endsWith(`-${k}`));
  return kind ? { base: handle.slice(0, -kind.length - 1), kind } : null;
}

/** Shopify matches whole designs, so a search for earrings must not bring back their pendants. */
export function matchesPieceQuery(product: Product, query: string) {
  if (!product.design) return true;
  const earrings = /\b(?:earrings?|studs?)\b/i.test(query), pendant = /\b(?:pendants?|necklaces?)\b/i.test(query);
  return earrings === pendant || (product.design.kind === 'earrings') === earrings;
}

/** The storefront page and photograph for a bag line, when the site has its own. */
export function bagPiece(handle: string, optionTitle: string) {
  const kind = optionKind(optionTitle), gallery = photos[localIdFor(handle, 'handle') || ''];
  if (kind && gallery) return { handle: `${handle}-${kind}`, photo: gallery[kind][0] };
  const lead = (extraPhotos as Record<string, (Photo & { main?: boolean })[]>)[localIdFor(handle, 'handle') || '']?.[0];
  return lead?.main ? { handle, photo: lead } : null;
}
