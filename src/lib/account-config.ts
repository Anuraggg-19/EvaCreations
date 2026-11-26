import { shopDomain, siteOrigin } from './commerce-config';

/** Non-secret diagnostics shared by the server and the account setup command. */
export function accountConfigurationIssues(): string[] {
  const issues: string[] = [];
  for (const name of ['SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID', 'SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_SECRET', 'KV_REST_API_URL', 'KV_REST_API_TOKEN'] as const) {
    if (!process.env[name]?.trim()) issues.push(`${name} is missing.`);
  }
  if ((process.env.SESSION_SECRET?.length || 0) < 32) issues.push('SESSION_SECRET must contain at least 32 random characters.');
  try { shopDomain(); } catch { issues.push('SHOPIFY_STORE_DOMAIN must be a myshopify.com domain.'); }
  try {
    if (new URL(siteOrigin()).protocol !== 'https:') throw new Error();
  } catch { issues.push('SITE_URL must be the HTTPS origin registered for customer login.'); }
  if (process.env.KV_REST_API_URL) {
    try {
      const url = new URL(process.env.KV_REST_API_URL);
      if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) throw new Error();
    } catch { issues.push('KV_REST_API_URL must be a valid HTTPS Redis REST endpoint.'); }
  }
  return issues;
}

export const accountConfigured = () => accountConfigurationIssues().length === 0;
