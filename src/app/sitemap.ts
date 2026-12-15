import { getCatalogue } from '@/lib/catalogue';
export default async function sitemap(){const origin=process.env.SITE_URL||'http://localhost:3000';if(process.env.COMMERCE_PROVIDER!=='shopify')return [];const c=await getCatalogue();return ['','/collections','/about','/contact',...c.categories.map(x=>`/collections/${x.slug}`),...c.products.map(x=>`/products/${x.handle}`)].map(path=>({url:origin+path}));}

export const dynamic = 'force-dynamic';
