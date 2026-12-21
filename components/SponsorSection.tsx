'use client';
import {useEffect,useState} from 'react';
import {SPONSOR_URL,visibleSponsorOffers,type StoredSponsorOffer} from '@/lib/sponsor/public';
import {eventTime} from '@/lib/community';

export default function SponsorSection({offers}:{offers:StoredSponsorOffer[]}){
  const [now,setNow]=useState(()=>Date.now());
  useEffect(()=>{const timer=window.setInterval(()=>setNow(Date.now()),60_000);return()=>window.clearInterval(timer);},[]);
  const visible=visibleSponsorOffers(offers,true,new Date(now));
  return <section aria-labelledby="sponsor-heading" data-sponsor="chef-on-call" className="mx-auto w-full max-w-6xl px-6 pb-4 pt-10">
    <div className="border-l-4 border-amber-400 bg-amber-400/5 p-5 sm:p-6">
      <p className="text-xs font-semibold uppercase tracking-widest text-amber-200">Paid sponsorship · Waterloo</p>
      <h2 id="sponsor-heading" className="mt-2 text-2xl font-semibold text-white">Sponsored by Chef On Call</h2>
      <p className="mt-3 max-w-prose text-sm leading-relaxed text-slate-300">Student promotions from our sponsor. Purchase requirements and other conditions may apply. These offers are separate from community freebies.</p>
      {visible.length>0&&<div className="mt-6 grid gap-6 sm:grid-cols-2">{visible.map(offer=><article key={offer.id} className="min-w-0 border-t border-amber-300/25 pt-4">
        <h3 className="text-lg font-semibold text-white">{offer.title}</h3>
        <p className="mt-2 text-sm font-medium text-amber-100">{offer.terms}</p>
        <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-300">{offer.conditions}</p>
        {offer.valid_from&&<p className="mt-2 text-xs text-slate-300">Valid from {eventTime(offer.valid_from)} (Toronto).</p>}
        {offer.valid_until&&<p className="mt-1 text-xs text-slate-300">Expires {eventTime(offer.valid_until)} (Toronto).</p>}
        <a href={SPONSOR_URL} target="_blank" rel="sponsored noopener noreferrer" className="mt-4 inline-flex min-h-11 items-center text-sm font-semibold text-amber-200 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-400">View offer and redemption terms at Chef On Call<span className="sr-only"> (opens in a new tab)</span></a>
      </article>)}</div>}
      {!visible.length&&<p className="mt-4 text-sm text-slate-300">Check Chef On Call for its current Waterloo offers and full terms.</p>}
      <a href={SPONSOR_URL} target="_blank" rel="sponsored noopener noreferrer" className="mt-5 inline-flex min-h-11 items-center rounded border border-amber-300/50 px-4 py-2 text-sm font-semibold text-amber-200 hover:bg-amber-300/10 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-400">View current student deals<span className="sr-only"> at Chef On Call (opens in a new tab)</span></a>
      {visible.length>0&&<p className="mt-4 text-xs text-slate-400">Checked {eventTime(visible[0].verified_at)} (Toronto). Offers can change between daily checks; confirm with Chef On Call before ordering.</p>}
    </div>
  </section>;
}
