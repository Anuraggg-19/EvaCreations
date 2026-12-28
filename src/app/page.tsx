import aliases from '@/data/catalogue-aliases.json';
import { uniqueProducts } from '@/lib/catalogue-identity';
import brand from '@/data/brand.json';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { getCatalogue } from '@/lib/catalogue';
import merchandising from '@/data/merchandising.json';
import { Hero } from '@/components/hero';
import { CategoryGrid } from '@/components/category-grid';
import Image from 'next/image';
import mapping from '@/data/shopify-mapping.json';
import { ProductCard } from '@/components/product-card';
export default async function Home(){
  const {categories,products,mode}=await getCatalogue();
  const cats=categories;
  const slides=merchandising.slides.flatMap(s=>{const category=cats.find(c=>c.slug===s.category);return category?[{...s,href:`/collections/${category.slug}`}]:[];});
  const curated=merchandising.featuredProductIds as string[];
  const spotlights=merchandising.spotlights.flatMap(tile=>{
    const localId=Object.entries(mapping.products).find(([,entry])=>entry.handle===tile.handle)?.[0];
    const product=products.find(p=>mode==='local'?(p.design?.id||p.id)===localId:(p.design?.handle||p.handle)===tile.handle);
    return product?[{...tile,product}]:[];
  });
  const detail=products.filter(p=>p.categoryIds.includes(cats.find(c=>c.slug==='earrings')?.id||'')).slice(1,5);
  // Give the automatic edit its own photos, leaving explicit merchant picks intact.
  const usedPhotos=new Set([
    ...cats.map(c=>c.image.url),
    ...spotlights.map(s=>s.product.images[0]?.url),
    ...detail.map(p=>p.images[0]?.url),
  ]);
  const featured=curated.length?uniqueProducts(curated.flatMap(id=>{
    const target=mode==='local'?(aliases.productIds as Record<string,string>)[id]||id:id;
    return products.find(p=>p.id===target)||[];
  })):cats.flatMap(category=>{
    const pick=products.find(p=>p.categoryIds.includes(category.id)&&p.images[0]&&
      !usedPhotos.has(p.images[0].url)&&p.price&&p.available!==false&&p.availabilityStatus!=='sold_out');
    if(!pick)return [];
    usedPhotos.add(pick.images[0].url);
    return [pick];
  }).slice(0,4);
  return <><Hero slides={slides}/><section className="section categories-section"><div className="section-heading centered"><span className="eyebrow">DISCOVER OUR COLLECTIONS</span><h2>A world of little wonders.</h2><p>Shop by category. Find your kind of beautiful.</p></div><CategoryGrid categories={cats}/></section><section className="section featured-section"><div className="section-heading split"><div><span className="eyebrow">THE EVA EDIT</span><h2>Explore our jewellery</h2></div><Link className="text-link" href="/collections/all">View the collection <ArrowUpRight size={17}/></Link></div><div className="product-grid">{featured.map(p=><ProductCard key={p.id} product={p}/>)}</div></section>
    {spotlights.length>0&&<section className="section spotlights" aria-label="Featured designs">
      {spotlights.map(({product,image,alt,label})=>(
        <Link key={product.id} href={`/products/${product.handle}`} className="spotlight">
          <div className="spotlight-photo">
            <Image src={image} alt={alt} fill sizes="(max-width:640px) 100vw, (max-width:1440px) 45vw, 640px"/>
          </div>
          <div className="spotlight-caption">
            <div><span className="eyebrow">{label}</span><h2>{product.design?.title||product.title}</h2></div>
            <ArrowUpRight size={24} strokeWidth={1.3} aria-hidden/>
          </div>
        </Link>
      ))}
    </section>}
    {detail.length>0&&<section className="section"><div className="section-heading split"><div><span className="eyebrow">UP CLOSE & PERSONAL</span><h2>It’s all in the details</h2></div><Link className="text-link" href="/collections/earrings">Discover earrings <ArrowUpRight size={17}/></Link></div><div className="product-grid">{detail.map(p=><ProductCard key={p.id} product={p}/>)}</div></section>}<section className="brand-story"><span className="eyebrow">{brand.story.eyebrow}</span><h2>{brand.story.heading}<br/><em>{brand.story.accent}</em></h2><p style={{whiteSpace:'pre-line'}}>{brand.story.description}</p><Link className="text-link" href="/about">Meet EVA <ArrowUpRight size={16}/></Link><span className="story-star">✳</span></section></>;
}
