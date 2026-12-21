import {loadVoteStates} from '@/lib/vote-server';
import { loadPublicListings } from '@/lib/community-server';
import SubmitFreebie from '@/components/SubmitFreebie';
import CommunityFeed from '@/components/CommunityFeed';
import SponsorSection from '@/components/SponsorSection';
import {loadSponsorOffers} from '@/lib/sponsor/server';

export default async function CommunityBrowser() {
  const sponsor=<SponsorSection offers={await loadSponsorOffers()}/>;
  let listings;
  try { listings=await loadPublicListings(); }
  catch { return <>{sponsor}<SubmitFreebie/><section role="alert" className="mx-auto my-8 max-w-5xl rounded border border-white/20 p-6"><h2 className="text-xl font-semibold">Listings are temporarily unavailable</h2><p className="mt-2 text-slate-300">Please try again later. If you run this app locally, configure Supabase and apply the listing migration to your local database.</p><a href="/login" className="mt-4 inline-block text-amber-200 underline">Reload listings</a></section></>; }
  const voteStates=await loadVoteStates(listings);
  return <>{sponsor}<SubmitFreebie/><CommunityFeed listings={listings} voteStates={voteStates}/></>;
}
