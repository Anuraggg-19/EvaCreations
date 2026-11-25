import Link from 'next/link';
import type { Category } from '@/lib/types';
import brand from '@/data/brand.json';
import { Wordmark } from './wordmark';
export function Footer({categories}:{categories:Category[]}){
  return <footer><div className="footer-grid"><div className="footer-brand"><Wordmark/><p style={{whiteSpace:'pre-line'}}>{brand.footerTagline}</p><span className="footer-flower">✳</span></div><div><h3>Explore</h3>{brand.footerExplore.map(l=><Link key={l.href} href={l.href}>{l.label}</Link>)}</div><div><h3>Collections</h3>{categories.map(c=><Link key={c.id} href={`/collections/${c.slug}`}>{c.name}</Link>)}</div><div><h3>Let's connect</h3>{brand.footerConnect.map(l=><Link key={l.href} href={l.href}>{l.label}</Link>)}{(brand.socialLinks as {label:string;href:string}[]).map(l=><a key={l.href} href={l.href} rel="noopener noreferrer" target="_blank">{l.label}</a>)}</div></div><div className="footer-bottom"><span>© {new Date().getFullYear()} {brand.name}</span><span>{brand.signoff}</span><Link href="#top">Back to top ↑</Link></div></footer>;
}
