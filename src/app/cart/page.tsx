import { CartContents } from '@/components/cart';
export const metadata={title:'Your shopping bag',robots:{index:false}};
export default function CartPage(){return <div className="section narrow-page"><p className="eyebrow">SOMETHING LOVELY AWAITS</p><h1>Your shopping bag</h1><CartContents/></div>;}
