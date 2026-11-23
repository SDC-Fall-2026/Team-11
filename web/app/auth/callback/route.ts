
import { NextResponse } from "next/server";
import { createClient } from "../../../lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");

  // Check that Google returned an authorization code.
  if (!code) {
    return NextResponse.redirect(
      `${origin}/auth?error=auth-callback-failed`
    );
  }

  const supabase = await createClient();

  // Exchange the code for a Supabase sign-in session.
  const { error: exchangeError } =
    await supabase.auth.exchangeCodeForSession(code);

  if (exchangeError) {
    return NextResponse.redirect(
      `${origin}/auth?error=auth-callback-failed`
    );
  }

  // Get the signed-in user's information.
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  const email = user?.email?.toLowerCase();

  // Only allow UW email addresses.
  if (
    userError ||
    !email ||
    !email.endsWith("@wisc.edu")
  ) {
    await supabase.auth.signOut();

    return NextResponse.redirect(
      `${origin}/auth?error=uw-email-required`
    );
  }

  // Successful UW sign-in.
  return NextResponse.redirect(`${origin}/auth`);
}
