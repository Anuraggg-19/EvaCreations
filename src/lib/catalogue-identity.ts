import type { Product } from './types';

export function canonicalSavedIds(ids: string[], aliases: Record<string,string>): string[] {
  return [...new Set(ids.map(id => aliases[id] || id))];
}

export function matchesProduct(product: Product, query: string): boolean {
  return [product.title, product.description, ...product.categoryIds, ...(product.searchAliases || [])]
    .join(' ').toLowerCase().includes(query.toLowerCase());
}

export function uniqueProducts(products: Product[]): Product[] {
  return [...new Map(products.map(product => [product.id, product])).values()];
}
