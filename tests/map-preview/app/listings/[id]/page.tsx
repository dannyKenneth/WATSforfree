import {notFound} from 'next/navigation';
import Link from 'next/link';
import CommunityCard from '@/components/CommunityCard';
import {findPublicListing} from '@/lib/community';
import {mapFixtures} from '../../../../fixtures/map';
export default async function Detail({params}:{params:Promise<{id:string}>}){
  const {id}=await params;
  const row=findPublicListing(mapFixtures(),id);
  if(!row) return notFound();
  return <main className="mx-auto max-w-3xl p-6"><Link href="/" className="text-amber-200 underline">Back to fixture map</Link><h1 className="my-6 text-2xl">Fixture detail</h1><CommunityCard listing={row} detail/></main>;
}
