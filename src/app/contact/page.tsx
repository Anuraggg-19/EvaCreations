import Link from 'next/link';
import { Mail } from 'lucide-react';
export const metadata={title:'Contact us'};
export default function Contact(){const email=process.env.CONTACT_EMAIL;return <div className="section narrow-page info-page"><span className="eyebrow">LET’S CONNECT</span><h1>A little conversation.</h1>{email?<><p>For questions about the collection, get in touch with EVA Creations.</p><a className="button" href={`mailto:${email}`}><Mail size={17}/>{email}</a></>:<><p>Our online catalogue is taking shape. Contact details will be available here before online ordering opens.</p><Link className="button outline" href="/collections/all">Explore the collection</Link></>}</div>;}
