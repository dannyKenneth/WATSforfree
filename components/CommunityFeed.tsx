'use client';
import type {VoteSnapshot} from '@/lib/votes';
import { useEffect, useMemo, useState } from 'react';
import CommunityMap from '@/components/CommunityMap';
import CommunityCard from '@/components/CommunityCard';
import type { PublicListing } from '@/lib/community';
import { DEFAULT_MAP_FILTERS, mapFeedListings } from '@/lib/community-map';

export default function CommunityFeed({listings,voteStates={}}:{listings:PublicListing[];voteStates?:Record<string,VoteSnapshot>}) {
  const [category,setCategory]=useState(DEFAULT_MAP_FILTERS.category), [campus,setCampus]=useState(DEFAULT_MAP_FILTERS.campus);
  const [pricing,setPricing]=useState<'free'|'all'>(DEFAULT_MAP_FILTERS.pricing);
  const [now,setNow]=useState(()=>Date.now());
  useEffect(()=>{const interval=window.setInterval(()=>setNow(Date.now()),60_000);return()=>window.clearInterval(interval);},[]);
  // Never let an already-rendered occurrence remain active after its end.
  const current=useMemo(()=>listings.filter(r=>Date.parse(r.nextEnd)>now),[listings,now]);
  const visible=useMemo(()=>mapFeedListings(current,{category,campus,pricing},now),[current,category,campus,pricing,now]);
  return <section aria-labelledby="community-heading" className="mx-auto w-full max-w-6xl px-6 py-10">
    <h2 id="community-heading" className="text-3xl font-semibold">Campus food, merch and supplies</h2>
    <p className="mt-3 max-w-prose text-slate-300">Verified Free and Pay what you can offers around Waterloo and Laurier. Upcoming events are labeled; all times use America/Toronto.</p>
    <div className="my-6 flex flex-wrap gap-5">
      <label className="flex flex-col gap-2 text-sm">Category<select value={category} onChange={e=>setCategory(e.target.value)} className="rounded border border-white/30 bg-slate-950 p-3 focus-visible:outline-2 focus-visible:outline-amber-400"><option value="all">All categories</option><option value="food">Food</option><option value="merch">Merch</option><option value="supplies">Supplies</option></select></label>
      <label className="flex flex-col gap-2 text-sm">Campus<select value={campus} onChange={e=>setCampus(e.target.value)} className="rounded border border-white/30 bg-slate-950 p-3 focus-visible:outline-2 focus-visible:outline-amber-400"><option value="all">All campuses</option><option value="waterloo">University of Waterloo</option><option value="laurier">Wilfrid Laurier</option><option value="community">Local community</option></select></label>
      <label className="flex flex-col gap-2 text-sm">Offers<select value={pricing} onChange={e=>setPricing(e.target.value as 'free'|'all')} className="min-h-11 rounded border border-white/30 bg-slate-950 p-3 focus-visible:outline-2 focus-visible:outline-amber-400"><option value="free">Free</option><option value="all">Free and Pay what you can</option></select></label>
    </div>
    <h3 className="mb-3 text-lg font-semibold">Matching offers with confirmed locations</h3>
    <CommunityMap listings={visible} now={now}/>
    <div id="community-list" tabIndex={-1} className="scroll-mt-6 focus-visible:outline-2 focus-visible:outline-amber-400">
    <p className="my-6 text-sm text-slate-300" role="status">{visible.length} listings</p>
    {visible.length ? <div className="grid gap-5 md:grid-cols-2">{visible.map(row=><CommunityCard key={row.id} listing={row} voteState={voteStates[row.id]}/>)}</div>:<p className="rounded border border-white/20 p-6">No verified offers match these filters right now. Try another category or campus, or check back later.</p>}
    </div>
    <p className="mt-6 text-sm text-slate-300">New offers are loaded when you refresh this page.</p>
  </section>;
}
