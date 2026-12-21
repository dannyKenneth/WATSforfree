'use client';
import { useEffect, useMemo, useState } from 'react';
import ListingsMap from '@/components/ListingsMap';
import CommunityCard from '@/components/CommunityCard';
import { filterListings, mapListings, type PublicListing } from '@/lib/community';

export default function CommunityFeed({listings}:{listings:PublicListing[]}) {
  const [category,setCategory]=useState('all'), [campus,setCampus]=useState('all');
  const [now,setNow]=useState(()=>Date.now());
  useEffect(()=>{const interval=window.setInterval(()=>setNow(Date.now()),60_000);return()=>window.clearInterval(interval);},[]);
  // Never let an already-rendered occurrence remain active after its end.
  const current=useMemo(()=>listings.filter(r=>Date.parse(r.nextEnd)>now),[listings,now]);
  const visible=filterListings(current,category,campus);
  const mapped=mapListings(visible,new Date(now)).map(row=>({
    id:row.id,title:row.title,event:row.title,category:row.category,location:row.location,
    date:row.nextStart,description:row.summary,source:row.organizer,sourceUrl:row.sourceUrl,
    coordinates:row.coordinates!,
  }));
  return <section aria-labelledby="community-heading" className="mx-auto w-full max-w-6xl px-6 py-10">
    <h2 id="community-heading" className="text-3xl font-semibold">Campus food, merch and supplies</h2>
    <p className="mt-3 max-w-prose text-slate-300">Verified Free and Pay what you can offers around Waterloo and Laurier. Upcoming events are labeled; all times use America/Toronto.</p>
    <div className="my-6 flex flex-wrap gap-5">
      <label className="flex flex-col gap-2 text-sm">Category<select value={category} onChange={e=>setCategory(e.target.value)} className="rounded border border-white/30 bg-slate-950 p-3 focus-visible:outline-2 focus-visible:outline-amber-400"><option value="all">All categories</option><option value="food">Food</option><option value="merch">Merch</option><option value="supplies">Supplies</option></select></label>
      <label className="flex flex-col gap-2 text-sm">Campus<select value={campus} onChange={e=>setCampus(e.target.value)} className="rounded border border-white/30 bg-slate-950 p-3 focus-visible:outline-2 focus-visible:outline-amber-400"><option value="all">All campuses</option><option value="waterloo">University of Waterloo</option><option value="laurier">Wilfrid Laurier</option><option value="community">Local community</option></select></label>
    </div>
    <h3 className="mb-3 text-lg font-semibold">Current food offers with confirmed locations</h3>
    <ListingsMap listings={mapped} userLocation={null}/>
    {!mapped.length && <p className="mt-3 text-sm text-slate-300">No current food offers with confirmed map locations for these filters. Upcoming offers and other categories appear below.</p>}
    <p className="my-6 text-sm text-slate-300" role="status">{visible.length} listings</p>
    {visible.length ? <div className="grid gap-5 md:grid-cols-2">{visible.map(row=><CommunityCard key={row.id} listing={row}/>)}</div>:<p className="rounded border border-white/20 p-6">No verified offers match these filters right now. Try another category or campus, or check back later.</p>}
    <p className="mt-6 text-sm text-slate-300">New offers are loaded when you refresh this page.</p>
  </section>;
}
