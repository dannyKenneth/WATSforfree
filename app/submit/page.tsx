import Link from 'next/link';
import SubmitFreebie from '@/components/SubmitFreebie';
import {submissionURL} from '@/lib/submission-config';
export const dynamic='force-dynamic';
export default function SubmitPage(){return <main className="mx-auto max-w-4xl px-6 py-12"><h1 className="text-3xl font-semibold">Submit a freebie</h1><p className="my-5 text-slate-300">Tell us what is free or Pay what you can, who can claim it, and when and where it is available. Every submission is reviewed before publication; submission does not guarantee approval.</p>{submissionURL()?<SubmitFreebie/>:<p role="status">Submissions are not open yet. Please check back later.</p>}<Link href="/login" className="mt-6 inline-block text-amber-200 underline">Back to listings</Link></main>;}
