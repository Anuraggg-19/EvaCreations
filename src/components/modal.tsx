'use client';
import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
export function Modal({open,close,title,children,className=''}:{open:boolean;close:()=>void;title:string;children:ReactNode;className?:string}){
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{const dialog=ref.current;if(!dialog)return;if(open){dialog.showModal();const old=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{dialog.close();document.body.style.overflow=old;};}dialog.close();},[open]);
  return <dialog ref={ref} className={`modal ${className}`} aria-label={title} onCancel={close} onClick={e=>{if(e.target===e.currentTarget)close();}}><div className="modal-inner"><div className="modal-heading"><h2>{title}</h2><button className="icon-button" onClick={close} aria-label={`Close ${title}`}><X/></button></div>{children}</div></dialog>;
}
