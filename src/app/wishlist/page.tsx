import { getCatalogue } from '@/lib/catalogue';
import { CatalogueGrid } from '@/components/catalogue-grid';
export const metadata={title:'Your wishlist',robots:{index:false}};
export default async function Wishlist(){const c=await getCatalogue();return <div className="section page-section"><div className="collection-heading"><span className="eyebrow">YOUR PERSONAL EDIT</span><h1>The pieces you love</h1><p>Saved for a little later. Kept on this browser.</p></div><CatalogueGrid products={c.products} categories={c.categories} basePath="/wishlist" wishlist/></div>;}
