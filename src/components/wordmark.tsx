import Link from 'next/link';
import Image from 'next/image';
import brand from '@/data/brand.json';
export function Wordmark(){
  return <Link className="wordmark" href="/" aria-label={`${brand.name} home`}>{brand.logo?<Image src={brand.logo} width={175} height={70} alt={brand.name}/>:<><span>{brand.wordmark}</span><small>{brand.wordmarkSubtitle}</small></>}</Link>;
}
