import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
export const metadata={title:'Meet EVA',alternates:{canonical:'/about'}};
export default function About(){return <div className="about-page"><p className="eyebrow">EVA CREATIONS</p><h1>Little details.<br/><em>Personally yours.</em></h1><span className="about-star">✳</span><p className="about-intro">A piece of jewellery can be a finishing touch,<br/>a favourite detail, a way to feel more like yourself.</p><p>Welcome to the EVA Creations collection. Explore earrings, necklaces and more, and find the details that speak to your style.</p><Link className="button" href="/collections/all">Discover the collection <ArrowRight size={16}/></Link></div>;}
