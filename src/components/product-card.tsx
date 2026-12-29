'use client';
import Image from 'next/image';
import Link from 'next/link';
import { Heart, ArrowUpRight } from 'lucide-react';
import type { Product, Photo } from '@/lib/types';
import { money } from '@/lib/format';
import { useStore } from './store-provider';
import { useState } from 'react';
export function PhotoImage({photo,priority=false,className='',sizes='(max-width:640px) 50vw, 25vw'}:{photo?:Photo;priority?:boolean;className?:string;sizes?:string}){
  const [failed,setFailed]=useState(false);
  if(!photo||failed)return <span className="image-fallback">EVA <small>Photograph coming soon</small></span>;
  return <Image src={photo.url} alt={photo.alt} fill sizes={sizes} priority={priority} className={className} onError={()=>setFailed(true)}/>;
}
export function WishlistButton({product,extended=false}:{product:Product;extended?:boolean}){
  const {saved,toggleSaved}=useStore();const active=saved.includes(product.id);
  return <button className={extended?'wishlist-full':'heart-button'} onClick={()=>toggleSaved(product.id)} aria-pressed={active} aria-label={`${active?'Remove':'Save'} ${product.title}${active?' from':' to'} wishlist`}><Heart size={18} fill={active?'currentColor':'none'}/>{extended&&(active?'Saved to your wishlist':'Save to wishlist')}</button>;
}
export function ProductCard({product}:{product:Product}){
  return <article className="product-card"><div className="product-photo"><Link href={`/products/${product.handle}`} aria-label={`View ${product.title}`}><PhotoImage photo={product.images[0]}/>{product.images[1]&&<PhotoImage photo={product.images[1]} className="alternate-photo"/>}</Link><WishlistButton product={product}/><Link className="card-view" href={`/products/${product.handle}`}>Discover the piece <ArrowUpRight size={15}/></Link></div><div className="product-caption"><div><Link href={`/products/${product.handle}`}><h3>{product.title}</h3></Link>{(product.price||product.availabilityStatus!=='sold_out')&&<p>{product.catalogueOptions?.length?'From ':''}{money(product.price)}</p>}</div>{product.availabilityStatus==='sold_out'&&<span className="sold-out-label">Sold out</span>}<span className="tiny-diamond">◇</span></div></article>;
}
