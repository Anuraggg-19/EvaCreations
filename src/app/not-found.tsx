import Link from 'next/link';
export default function NotFound(){return <div className="section empty-state"><span className="eyebrow">A LITTLE DETOUR</span><h1>This piece is out of sight.</h1><p>We couldn’t find that page.</p><Link href="/collections/all" className="button">Back to the collection</Link></div>;}
