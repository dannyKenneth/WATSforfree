import Link from 'next/link';
export default function MissingListing(){return <main className="mx-auto max-w-3xl px-6 py-16"><h1 className="text-2xl">Listing unavailable</h1><p className="my-4">This offer is not available to view.</p><Link href="/login" className="text-amber-200 underline">Browse current listings</Link></main>;}
