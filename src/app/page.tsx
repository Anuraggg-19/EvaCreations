import aliases from '@/data/catalogue-aliases.json';
import { uniqueProducts } from '@/lib/catalogue-identity';
import brand from '@/data/brand.json';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight, Sparkle } from 'lucide-react';
import { getCatalogue } from '@/lib/catalogue';
import merchandising from '@/data/merchandising.json';
import { Hero } from '@/components/hero';
import { CategoryGrid } from '@/components/category-grid';
import { ProductCard, PhotoImage } from '@/components/product-card';
export default async function Home(){
  const {categories,products,mode}=await getCatalogue();
  const cats=categories;
  const slides=merchandising.slides.flatMap(s=>{const category=cats.find(c=>c.slug===s.category);return category?[{...s,image:category.image,href:`/collections/${category.slug}`}]:[];});
  const curated=merchandising.featuredProductIds as string[];
  const featured=uniqueProducts(curated.length?curated.flatMap(id=>products.find(p=>p.id===(mode==='local'?(aliases.productIds as Record<string,string>)[id]||id:id))||[]):cats.filter(c=>c.name!=='Other').slice(0,4).flatMap(c=>products.find(p=>p.images.some(i=>i.url===c.image.url))||[]));
  const editorial=cats.find(c=>c.slug===brand.editorial.category)||cats[0];
  const detail=products.filter(p=>p.categoryIds.includes(cats.find(c=>c.slug==='earrings')?.id||'')).slice(1,5);
  return <><Hero slides={slides}/><section className="section categories-section"><div className="section-heading centered"><span className="eyebrow">DISCOVER OUR COLLECTIONS</span><h2>A world of little wonders.</h2><p>Shop by category. Find your kind of beautiful.</p></div><CategoryGrid categories={cats}/></section><section className="section featured-section"><div className="section-heading split"><div><span className="eyebrow">THE EVA EDIT</span><h2>Explore our jewellery</h2></div><Link className="text-link" href="/collections/all">View the collection <ArrowUpRight size={17}/></Link></div><div className="product-grid">{featured.map(p=><ProductCard key={p.id} product={p}/>)}</div></section>{editorial&&<section className="editorial"><div className="editorial-photo"><PhotoImage photo={editorial.image} sizes="(max-width:768px) 100vw, 50vw"/><span className="editorial-photo-label">THE BEAUTY IS IN THE DETAILS</span></div><div className="editorial-copy"><Sparkle size={32} strokeWidth={1}/><span className="eyebrow light">{brand.editorial.eyebrow}</span><h2 style={{whiteSpace:'pre-line'}}>{brand.editorial.heading}</h2><p style={{whiteSpace:'pre-line'}}>{brand.editorial.description}</p><Link className="button ivory" href={`/collections/${editorial.slug}`}>{brand.editorial.cta} <ArrowRight size={16}/></Link></div></section>}{detail.length>0&&<section className="section"><div className="section-heading split"><div><span className="eyebrow">UP CLOSE & PERSONAL</span><h2>It’s all in the details</h2></div><Link className="text-link" href="/collections/earrings">Discover earrings <ArrowUpRight size={17}/></Link></div><div className="product-grid">{detail.map(p=><ProductCard key={p.id} product={p}/>)}</div></section>}<section className="brand-story"><span className="eyebrow">{brand.story.eyebrow}</span><h2>{brand.story.heading}<br/><em>{brand.story.accent}</em></h2><p style={{whiteSpace:'pre-line'}}>{brand.story.description}</p><Link className="text-link" href="/about">Meet EVA <ArrowUpRight size={16}/></Link><span className="story-star">✳</span></section></>;
}
