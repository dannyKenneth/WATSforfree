import {listingReturnPath} from '@/lib/votes';
import { NextResponse, type NextRequest } from "next/server";
import { getSupabasePublicConfig } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const next = request.nextUrl.searchParams.get("next");
  const destination = new URL(listingReturnPath(next),request.url);
  const config = getSupabasePublicConfig();

  if (code && config) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      return NextResponse.redirect(destination);
    }
  }

  return NextResponse.redirect(
    new URL(`/login?confirmation=failed&next=${encodeURIComponent(listingReturnPath(next))}`, request.url)
  );
}
