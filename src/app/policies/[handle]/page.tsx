import { notFound } from 'next/navigation';
const titles:Record<string,string>={shipping:'Shipping information',returns:'Returns',privacy:'Privacy',terms:'Terms'};
export default async function Policy({params}:{params:Promise<{handle:string}>}){const {handle}=await params;if(!titles[handle])notFound();return <div className="section narrow-page info-page"><p className="eyebrow">CUSTOMER CARE</p><h1>{titles[handle]}</h1><p>Our store policies will be published before online ordering opens. No shipping or return terms have been announced yet.</p></div>;}
