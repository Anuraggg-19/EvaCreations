import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import type { Category } from '@/lib/types';
import { PhotoImage } from './product-card';
export function CategoryGrid({categories}:{categories:Category[]}){return <div className="category-grid">{categories.map((c,i)=><Link className="category-card" key={c.id} href={`/collections/${c.slug}`}><div className="category-photo"><PhotoImage photo={c.image}/><span className="category-number">0{i+1}</span></div><div><h3>{c.name}</h3><ArrowUpRight size={19}/></div></Link>)}</div>;}
