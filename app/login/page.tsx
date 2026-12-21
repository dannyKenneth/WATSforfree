import {listingReturnPath} from '@/lib/votes';
import { Suspense } from "react";
import CommunityBrowser from "@/components/CommunityBrowser";
import AuthForm from "@/components/AuthForm";

interface LoginPageProps {
  searchParams: Promise<{ confirmation?: string; next?:string }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { confirmation, next } = await searchParams;

  return (
    <>
    <AuthForm
      returnTo={listingReturnPath(next)}
      compact
      mode="login"
      confirmationFailed={confirmation === "failed"}
    />
    <Suspense fallback={<p role="status" className="p-8">Loading listings...</p>}><CommunityBrowser /></Suspense>
    </>
  );
}
