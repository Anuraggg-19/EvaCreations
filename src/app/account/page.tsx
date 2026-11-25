import { accountConfigured } from '@/lib/customer-account';
import { Account } from '@/components/account';
export const metadata={title:'Your account',robots:{index:false}};
export default async function AccountPage({searchParams}:{searchParams:Promise<{status?:string}>}){const {status}=await searchParams;return <div className="section narrow-page"><Account configured={accountConfigured()} loginError={status==='error'}/></div>;}
