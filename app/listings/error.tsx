'use client';
export default function ListingError({reset}:{reset:()=>void}){return <main className="p-8" role="alert"><h1 className="text-2xl">Unable to load listings</h1><p className="my-4">Please try again shortly.</p><button onClick={reset} className="rounded bg-amber-400 px-5 py-3 text-slate-950 focus-visible:outline-2 focus-visible:outline-white">Try again</button></main>;}
