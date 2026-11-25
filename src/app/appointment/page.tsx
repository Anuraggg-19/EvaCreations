import Link from 'next/link';
export const metadata={title:'Appointments'};
export default function Appointment(){const email=process.env.CONTACT_EMAIL;return <div className="section narrow-page info-page"><p className="eyebrow">A MOMENT FOR YOU</p><h1>Visit, discover, explore.</h1><p>Online appointment booking is not available yet.</p>{email?<a className="button" href={`mailto:${email}?subject=Appointment%20enquiry`}>Enquire by email</a>:<Link className="button outline" href="/wishlist">Keep a wishlist for later</Link>}</div>;}
