import { Suspense } from "react";
import CommunityBrowser from "@/components/CommunityBrowser";
import AuthForm from "@/components/AuthForm";

interface LoginPageProps {
  searchParams: Promise<{ confirmation?: string }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const { confirmation } = await searchParams;

  return (
    <>
    <AuthForm
      compact
      mode="login"
      confirmationFailed={confirmation === "failed"}
    />
    <Suspense fallback={<p role="status" className="p-8">Loading listings...</p>}><CommunityBrowser /></Suspense>
    </>
  );
}
