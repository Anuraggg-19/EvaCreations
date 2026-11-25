import { getCatalogue } from '@/lib/catalogue';
import { CategoryGrid } from '@/components/category-grid';
export const metadata={title:'Our collections',alternates:{canonical:'/collections'}};
export default async function Collections(){const c=await getCatalogue();return <div className="section page-section"><div className="section-heading centered"><span className="eyebrow">FIND YOUR FAVOURITES</span><h1>Our collections</h1><p>A little discovery. A lovely possibility.</p></div><CategoryGrid categories={c.categories}/></div>;}
