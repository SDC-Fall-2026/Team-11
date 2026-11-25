import { connection } from "next/server";
import { Suspense } from "react";
import { createClient } from "../../lib/supabase/server";
import SignInButton from "../sign-in-button";
import SignOutButton from "../sign-out-button";

type AuthPageProps = {
  searchParams: Promise<{ error?: string }>;
};

export default function AuthPage({
  searchParams,
}: AuthPageProps) {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center">
          Loading PeerConnect sign-in...
        </main>
      }
    >
      <AuthPageContent searchParams={searchParams} />
    </Suspense>
  );
}

async function AuthPageContent({
  searchParams,
}: AuthPageProps) {

  await connection();
  const { error: errorCode } = await searchParams;

  const supabase = await createClient();

  const { data, error } = await supabase.auth.getClaims();

  const email =
    typeof data?.claims?.email === "string"
      ? data.claims.email
      : null;

  let message = "";

  if (errorCode === "uw-email-required") {
    message =
      "PeerConnect is only available to UW-Madison students and members. Please sign in using your @wisc.edu Google account.";
  } else if (errorCode === "auth-callback-failed") {
    message =
      "Google sign-in could not be completed. Please try again.";
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 p-8">
      <h1 className="text-3xl font-bold">PeerConnect Sign-In</h1>

      {message && (
        <p
          role="alert"
          className="max-w-lg rounded-lg bg-red-100 p-4 text-red-800"
        >
          {message}
        </p>
      )}

      {!error && email ? (
        <div className="flex flex-col items-center gap-4">
          <p className="text-green-700">
            You are signed in!
          </p>

          <p>
            Signed in as: <strong>{email}</strong>
          </p>

          <SignOutButton />
        </div>
      ) : (
        <div className="flex flex-col items-center gap-4">
          <p>You are not signed in.</p>
          <SignInButton />
        </div>
      )}
    </main>
  );
}
