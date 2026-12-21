import AuthForm from '@/components/AuthForm';
import CommunityFeed from '@/components/CommunityFeed';
import { visibleListings } from '@/lib/community';
import { mapFixtures } from '../../fixtures/map';
export const dynamic='force-dynamic';
export default function Preview(){return <><AuthForm mode="login" compact/><CommunityFeed listings={visibleListings(mapFixtures())}/></>;}
