
"use client";

import { useState } from "react";
import { createClient } from "../lib/supabase/client";

export default function SignInButton() {
  const [error, setError] = useState("");

  async function handleSignIn() {
    setError("");

    const supabase = createClient();

    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
        queryParams: {
          hd: "wisc.edu",
          prompt: "select_account",
        },
      },
    });

    if (error) {
      setError(error.message);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={handleSignIn}
        className="rounded-lg bg-red-600 px-5 py-3 font-semibold text-white hover:bg-red-700"
      >
        Sign in with Google
      </button>

      {error && (
        <p className="mt-2 text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
