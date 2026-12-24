'use client';
import {useState} from 'react';
import Link from 'next/link';
import type {Product} from '@/lib/types';
import {money} from '@/lib/format';
import care from '@/data/care.json';
import {useStore} from './store-provider';
import {PhotoImage} from './product-card';

export function chainNote(p:Product){
  if(p.categoryIds.length!==1)return;
  const category=p.categoryIds[0];
  if(category==='pendants')return 'Chain not included';
  if(['pendant-necklaces','mangalsutra'].includes(category))return 'Chain included';
}

export function PieceInfo({p}:{p:Product}){
  const cat=p.categoryIds[0];
  const size=p.dimensions?.replace(/^pendant\s*=?/i,'').split(/chain length/i);
  const dimensions=size?.[0].match(/×\s*[\d.]+$/)?undefined:size?.[0].trim().replace(/\s*mm$/i,' mm').replace(/ INCHES LENGTH/i,' in');
  const length=p.chainLength||size?.[1]?.trim().replace(/\s*TO\s*/i,'–').replace(/\s*INCHES/i,' in');
  const fit=p.fit||(dimensions==='ADJUSTABLE'?'Adjustable':null);
  return <>
    {p.description&&<details className="product-info" open><summary>Description</summary><p style={{whiteSpace:'pre-line'}}>{p.description}</p></details>}
    <details className="product-info"><summary>Specifications</summary>
      {p.productType&&<p>Type: {p.productType}</p>}
      {cat&&<p>Category: {cat.replaceAll('-',' ')}</p>}
      <p>Metal: {p.material||'Silver'}</p>
      {p.weight&&<p>Approximate weight: {p.weight} g</p>}
      {chainNote(p)&&<p>{chainNote(p)}</p>}{fit&&<p>Fit: {fit}</p>}
    </details>
    {((dimensions&&dimensions!=='ADJUSTABLE')||length)&&<details className="product-info"><summary>Dimensions</summary>
      {dimensions&&dimensions!=='ADJUSTABLE'&&<p>{dimensions}</p>}{length&&<p>Chain: {length}</p>}
    </details>}
    <details className="product-info"><summary>Product care</summary><p>{care.all}</p><p>{care[cat as keyof typeof care]}</p></details>
  </>;
}

// Some Shopify designs sell the two pieces as variants of the same product.
// Never pair unrelated options such as ring sizes or finishes.
function pairedVariants(p:Product,selected:string){
  if(p.source!=='shopify'||p.matchingPiece||p.variants.length!==2)return;
  const earrings=p.variants.find(v=>/^earrings$/i.test(v.title.trim()));
  const pendant=p.variants.find(v=>/^pendant(?:\s*\+\s*chain)?$/i.test(v.title.trim()));
  if(!earrings?.availableForSale||!pendant?.availableForSale||
    ![earrings.id,pendant.id].includes(selected))return;
  const piece=(v:typeof earrings):Product=>({
    ...p,title:p.title+' '+v.title,variants:[v],price:v.price,
    categoryIds:[v===earrings?'earrings':v.title.includes('+')?'pendant-necklaces':'pendants'],
  });
  return selected===earrings.id?[piece(earrings),piece(pendant)]:[piece(pendant),piece(earrings)];
}

export function CompleteLook({p:product,qty,selected,onView}:{p:Product;qty:number;selected:string;onView:()=>void}){
  const [paired,setPaired]=useState(false);
  const [chainId,setChainId]=useState('');
  const {busy,changeCart,setCartOpen}=useStore();
  const available=(item:Product)=>item.source==='local'?item.availabilityStatus!=='sold_out'&&item.price:item.variants.some(v=>v.availableForSale);
  const pair=pairedVariants(product,selected);
  const p=pair?.[0]??product;
  const other=pair?.[1]??p.matchingPiece;
  const match=other&&available(other)?other:null;
  const chains=(p.chains||[]).filter(available);
  const offerChain=p.categoryIds.includes('pendants')||(paired&&match?.categoryIds.includes('pendants'));
  if(!available(p)||(!match&&!(offerChain&&chains.length)))return null;
  const chain=offerChain&&chains.find(c=>c.id===chainId);
  const items=[p,...(paired&&match?[match]:[]),...(chain?[chain]:[])];
  const variant=(item:Product)=>item.variants.find(v=>item===p?v.id===selected:v.availableForSale);
  const price=(item:Product)=>variant(item)?.price||item.price;
  const total=items.reduce((sum,item)=>sum+Number(price(item)?.amount)*qty,0);
  async function add(){
    const lines=items.map(item=>({merchandiseId:variant(item)?.id,quantity:qty}));
    if(await changeCart('add',{lines}))setCartOpen(true);
  }
  return <section className="look"><h2>Complete the look</h2>
    <div><label><input type="checkbox" checked disabled/> {p.title}</label>{money(price(p))}</div>
    {match&&<div><label><input type="checkbox" checked={paired} onChange={e=>{setPaired(e.target.checked);setChainId('')}}/> {match.title}</label>
      {pair?<button type="button" className="text-link" onClick={onView} aria-label="View set photos">View</button>:
        <Link href={'/products/'+match.handle}><PhotoImage photo={match.images[0]} sizes="38px"/>View</Link>}{money(price(match))}</div>}
    {pair&&chainNote(p)&&<p>{chainNote(p)}</p>}
    {offerChain&&chains.length>0&&<p>A chain is needed to wear this pendant. It is not included.</p>}
    {chain&&<Link href={'/products/'+chain.handle}><PhotoImage photo={chain.images[0]} sizes="38px"/>View chain</Link>}
    {offerChain&&chains.length>0&&<label>Add a chain<select value={chainId} onChange={e=>setChainId(e.target.value)}><option value="">No chain</option>{chains.map(c=><option key={c.id} value={c.id}>{c.title} · {money(price(c))}</option>)}</select></label>}
    {paired&&match&&chainNote(match)&&<p>{chainNote(match)}</p>}
    <div><strong>Total {qty>1?'× '+qty:''}</strong><strong>{money({amount:String(total),currencyCode:'INR'})}</strong></div>
    <button className="button full" disabled={busy||items.some(item=>!variant(item)?.availableForSale)} onClick={add}>Add selected to bag</button>
  </section>
}
