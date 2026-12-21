import VoteControl from '@/components/VoteControl';
import {hasVoting,type VoteSnapshot} from '@/lib/votes';
import Link from 'next/link';
import { eventTime, type PublicListing } from '@/lib/community';

export default function CommunityCard({listing, detail=false,voteState}:{listing:PublicListing;detail?:boolean;voteState?:VoteSnapshot}) {
  return <article className="min-w-0 rounded-xl border border-white/15 p-5 text-slate-200">
    <div className="mb-3 flex flex-wrap gap-2 text-sm text-amber-200">
      <span>{listing.pricing}</span><span>· {listing.category}</span><span>· {listing.campus}</span>
    </div>
    <h2 className="text-xl font-semibold text-white"><Link className="underline decoration-white/30 underline-offset-4 focus-visible:outline-2 focus-visible:outline-amber-400" href={`/listings/${listing.id}`}>{listing.title}</Link></h2>
    <p className="mt-3 leading-relaxed">{listing.summary}</p>
    <dl className="mt-4 space-y-3 text-sm leading-relaxed">
      <div><dt className="font-semibold">Organizer</dt><dd>{listing.organizer}</dd></div>
      <div><dt className="font-semibold">Availability</dt><dd>{listing.availability} · {listing.availabilityNotes || 'Check availability with the organizer before travelling.'}</dd></div>
      <div><dt className="font-semibold">{listing.recurring?'Next eligible occurrence':'Event time'} (America/Toronto)</dt><dd>{eventTime(listing.nextStart)} – {eventTime(listing.nextEnd)}</dd></div>
      {listing.recurring && <div><dt className="font-semibold">Schedule</dt><dd>{listing.schedule}{listing.scheduleExceptions && <span className="block">{listing.scheduleExceptions}</span>}</dd></div>}
      <div><dt className="font-semibold">Place</dt><dd>{listing.location}<br/>{listing.address}{!listing.coordinates && <span className="block text-slate-400">Map location not confirmed</span>}</dd></div>
      <div><dt className="font-semibold">Eligibility</dt><dd>{listing.eligibility || 'Confirm eligibility with the organizer.'}</dd></div>
      <div><dt className="font-semibold">Price and conditions</dt><dd>{listing.pricing} · {listing.priceConditions}</dd></div>
    </dl>
    <p className="mt-5 text-sm"><a href={listing.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-amber-200 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-amber-400">Organizer/source details</a></p>
    <p className="mt-2 text-xs text-slate-400">Last checked: {eventTime(listing.lastChecked)} (Toronto)</p>
    {hasVoting(listing)&&<VoteControl key={JSON.stringify(voteState)} id={listing.id} title={listing.title} initial={voteState}/>}
    {detail && <p className="mt-4 text-sm text-slate-300">Recurring dates shown exclude recorded closures and exceptions. Availability can change; consult the source before attending.</p>}
  </article>;
}
