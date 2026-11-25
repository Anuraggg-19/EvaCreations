'use client';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { PublicCart as Cart } from '@/lib/types';
import { canonicalSavedIds } from '@/lib/catalogue-identity';
type Store = { saved:string[];toggleSaved:(id:string)=>void;cart:Cart|null;cartOpen:boolean;setCartOpen:(open:boolean)=>void;busy:boolean;error:string;refresh:()=>Promise<void>;checkout:()=>Promise<void>;changeCart:(action:string,values:Record<string,unknown>)=>Promise<Cart|null> };
const Context=createContext<Store|null>(null);
const emptyAliases:Record<string,string>={};
export function StoreProvider({children,productAliases=emptyAliases}:{children:ReactNode;productAliases?:Record<string,string>}){
  const [saved,setSaved]=useState<string[]>([]),[hydrated,setHydrated]=useState(false),[cart,setCart]=useState<Cart|null>(null),[cartOpen,setCartOpen]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const lock=useRef(false);
  useEffect(()=>{try{const value=JSON.parse(localStorage.getItem('eva-wishlist')||'[]');if(Array.isArray(value))setSaved(canonicalSavedIds(value.filter(x=>typeof x==='string'),productAliases));}catch{}setHydrated(true);void refresh();},[productAliases]);
  useEffect(()=>{if(hydrated)try{localStorage.setItem('eva-wishlist',JSON.stringify(saved));}catch{}},[saved,hydrated]);
  async function refresh(){try{const response=await fetch('/api/cart');const data=await response.json();if(!response.ok)throw new Error(data.error);setCart(data.cart);setError('');}catch{setError('Your bag could not be loaded. Please retry.');}}
  async function changeCart(action:string,values:Record<string,unknown>){
    if(lock.current)return null;lock.current=true;setBusy(true);setError('');
    try{const response=await fetch('/api/cart',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...values})});const data=await response.json();if(!response.ok){if(response.status===409)setCart(null);throw new Error(data.error);}setCart(data.cart);return data.cart as Cart;}
    catch(e){setError(e instanceof Error?e.message:'Please try again.');return null;}
    finally{setBusy(false);lock.current=false;}
  }
  async function checkout(){
    if(lock.current)return;lock.current=true;setBusy(true);setError('');
    try{const response=await fetch('/api/checkout',{method:'POST'});const data=await response.json();if(!response.ok)throw new Error(data.error);window.location.assign(data.url);}
    catch(e){setError(e instanceof Error?e.message:'Checkout could not be opened.');}
    finally{setBusy(false);lock.current=false;}
  }
  return <Context.Provider value={{saved,toggleSaved:id=>setSaved(old=>old.includes(id)?old.filter(x=>x!==id):[...old,id]),cart,cartOpen,setCartOpen,busy,error,refresh,changeCart,checkout}}>{children}</Context.Provider>;
}
export function useStore(){const context=useContext(Context);if(!context)throw new Error('StoreProvider required');return context;}
