/** Shared configuration for server code and the private CLI. Never import secrets into client components. */
export function shopDomain() {
  const domain = process.env.SHOPIFY_STORE_DOMAIN?.trim().toLowerCase() || '';
  if (!/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/.test(domain)) throw new Error('Configure SHOPIFY_STORE_DOMAIN.');
  return domain;
}
export function apiVersion() {
  const version = process.env.SHOPIFY_API_VERSION || '2026-10';
  if (!/^\d{4}-(01|04|07|10)$/.test(version)) throw new Error('Invalid Shopify API version.');
  return version;
}
export function siteOrigin() {
  const url = new URL(process.env.SITE_URL || 'http://127.0.0.1:3000');
  if (url.username || url.password || url.pathname !== '/' || url.search || url.hash || !['http:', 'https:'].includes(url.protocol)) throw new Error('SITE_URL must be an origin.');
  if (process.env.COMMERCE_PROVIDER === 'shopify' && url.protocol !== 'https:') throw new Error('Shopify mode requires an HTTPS SITE_URL.');
  return url.origin;
}
export function checkoutUrl(value: string) {
  const url = new URL(value);
  const hosts = new Set([shopDomain(), ...(process.env.SHOPIFY_CHECKOUT_HOSTS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean)]);
  if (url.protocol !== 'https:' || url.username || url.password || url.port || !hosts.has(url.hostname)) throw new Error('Checkout domain has not been approved.');
  return url.toString();
}
