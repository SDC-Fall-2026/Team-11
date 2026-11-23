
import { NextResponse } from "next/server";
import { createClient } from "../../../lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");

  if (!code) {
    return NextResponse.redirect(
      `${origin}/auth?error=auth-callback-failed`
    );
  }

  const supabase = await createClient();

  const { error: exchangeError } =
    await supabase.auth.exchangeCodeForSession(code);

  if (exchangeError) {
    return NextResponse.redirect(
      `${origin}/auth?error=auth-callback-failed`
    );
  }

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  const email = user?.email?.toLowerCase();

  // Only allow UW email addresses.
  if (
    userError ||
    !user ||
    !email ||
    !email.endsWith("@wisc.edu")
  ) {
    await supabase.auth.signOut();

    return NextResponse.redirect(
      `${origin}/auth?error=uw-email-required`
    );
  }

  // Create a profile for new users.
  const { error: profileError } = await supabase
    .from("profiles")
    .upsert(
      {
        id: user.id,
        display_name:
          user.user_metadata?.full_name ??
          user.user_metadata?.name ??
          null,
      },
      {
        onConflict: "id",
        ignoreDuplicates: true,
      }
    );

  if (profileError) {
    console.error("Profile creation failed:", profileError);

    return NextResponse.redirect(
      `${origin}/auth?error=profile-creation-failed`
    );
  }

  return NextResponse.redirect(`${origin}/auth`);
}
