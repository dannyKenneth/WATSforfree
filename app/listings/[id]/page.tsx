import {loadVoteStates} from '@/lib/vote-server';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import CommunityCard from '@/components/CommunityCard';
import { loadPublicListing } from '@/lib/community-server';

export const dynamic='force-dynamic';
export default async function ListingPage({params}:{params:Promise<{id:string}>}) {
  const {id}=await params;
  const listing=await loadPublicListing(id);
  if(!listing) return notFound();
  const voteStates=await loadVoteStates([listing]);
  return <main className="mx-auto w-full max-w-3xl px-6 py-12"><Link href="/login" className="mb-6 inline-block text-amber-200 underline">Back to map and listings</Link><h1 className="mb-6 text-3xl font-semibold">Offer details</h1><CommunityCard listing={listing} voteState={voteStates[listing.id]} detail/></main>;
}
