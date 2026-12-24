'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';

type Slide = {
  id: string; image: string; alt: string; focalPoint: string;
  eyebrow: string; heading: string; cta: string; href: string;
};

export function Hero({slides}:{slides:Slide[]}) {
  const [index,setIndex]=useState(0);
  const [paused,setPaused]=useState(true);
  const [hover,setHover]=useState(false);
  const touch=useRef({x:0,y:0});
  useEffect(()=>{
    const media=window.matchMedia('(prefers-reduced-motion: reduce)');
    const update=()=>setPaused(media.matches);
    update();
    media.addEventListener('change',update);
    return ()=>media.removeEventListener('change',update);
  },[]);
  useEffect(()=>{
    if(paused||hover||slides.length<2)return;
    const timer=setInterval(()=>setIndex(i=>(i+1)%slides.length),8000);
    return ()=>clearInterval(timer);
  },[paused,hover,slides.length]);

  if(!slides.length)return null;
  const change=(i:number)=>{
    setIndex((i+slides.length)%slides.length);
    setPaused(true);
  };
  return <section className="hero" aria-label="EVA collection highlights" aria-roledescription="carousel"
    onPointerEnter={e=>{if(e.pointerType==='mouse')setHover(true)}}
    onPointerLeave={()=>setHover(false)}
    onFocusCapture={e=>{if(e.target.matches(':focus-visible'))setPaused(true)}}
    onTouchStart={e=>{const t=e.touches[0];touch.current={x:t.clientX,y:t.clientY}}}
    onTouchEnd={e=>{
      const t=e.changedTouches[0], dx=t.clientX-touch.current.x;
      if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(t.clientY-touch.current.y))change(index+(dx<0?1:-1));
    }}
    onKeyDown={e=>{
      if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
        e.preventDefault();
        change(index+(e.key==='ArrowRight'?1:-1));
      }
    }}>
    <div className="hero-main" aria-live={paused?'polite':'off'}>
      {slides.map((slide,i)=>(
        <div key={slide.id} className={i===index?'hero-slide is-current':'hero-slide'} aria-hidden={i!==index} inert={i!==index}>
          <div className="hero-copy">
            <span className="eyebrow light">{slide.eyebrow}</span>
            <h1>{slide.heading}</h1>
            <Link className="button ivory" href={slide.href}>{slide.cta} <ArrowRight size={17}/></Link>
          </div>
          <div className="hero-photo">
            <Image src={slide.image} alt={slide.alt} fill priority={i===0} sizes="(max-width:640px) 100vw, 55vw"
              style={{objectPosition:slide.focalPoint}}/>
          </div>
        </div>
      ))}
    </div>
    {slides.length>1&&<div className="hero-controls">
      <button aria-label="Previous slide" onClick={()=>change(index-1)}><ChevronLeft size={18}/></button>
      {slides.map((s,i)=><button className="hero-dot" key={s.id} aria-label={`Show slide ${i+1}: ${s.eyebrow}`}
        aria-current={i===index} onClick={()=>change(i)}/>)}
      <button aria-label="Next slide" onClick={()=>change(index+1)}><ChevronRight size={18}/></button>
      <button aria-label={paused?'Resume slideshow':'Pause slideshow'} onClick={()=>{setHover(false);setPaused(x=>!x)}}>
        {paused?<Play size={14}/>:<Pause size={14}/>}
      </button>
    </div>}
  </section>;
}
