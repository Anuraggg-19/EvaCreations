import type { Metadata } from 'next';
import '@fontsource/cormorant-garamond/400.css';
import '@fontsource/bodoni-moda/latin-400.css';
import '@fontsource/cormorant-garamond/500.css';
import '@fontsource/cormorant-garamond/400-italic.css';
import '@fontsource/manrope/400.css';
import '@fontsource/manrope/500.css';
import '@fontsource/manrope/600.css';
import './globals.css';
import aliases from '@/data/catalogue-aliases.json';
import { getCatalogue } from '@/lib/catalogue';
import { shopifySavedAliases } from '@/lib/shopify-identity';
import { StoreProvider } from '@/components/store-provider';
import { Header } from '@/components/header';
import { Footer } from '@/components/footer';
import { CartDrawer } from '@/components/cart';
export const dynamic = 'force-dynamic';
export const metadata:Metadata={metadataBase:new URL(process.env.SITE_URL||'http://localhost:3000'),title:{default:'EVA Creations — Jewellery, personally yours',template:'%s | EVA Creations'},description:'Explore the EVA Creations jewellery collection. Discover earrings, necklaces and the little details that feel like you.',robots:process.env.COMMERCE_PROVIDER==='shopify'?{index:true,follow:true}:{index:false,follow:false}};
export default async function Layout({children}:{children:React.ReactNode}){
  let catalogue;try{catalogue=await getCatalogue();}catch{catalogue={categories:[],mode:process.env.COMMERCE_PROVIDER||'local'};}
  return <html lang="en"><body id="top"><a className="skip-link" href="#main">Skip to content</a><StoreProvider productAliases={catalogue.mode==='local'?aliases.productIds:shopifySavedAliases()}><Header categories={catalogue.categories}/><main id="main">{children}</main><Footer categories={catalogue.categories}/><CartDrawer/></StoreProvider></body></html>;
}
