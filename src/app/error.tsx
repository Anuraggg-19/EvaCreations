'use client';
export default function ErrorPage({reset}:{reset:()=>void}){return <div className="section empty-state"><h1>A little pause.</h1><p>We couldn’t load the collection. Please try again shortly.</p><button className="button" onClick={reset}>Try again</button></div>;}
