"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "../../lib/supabase/client";

export default function DeleteAccountButton() {
  const supabase = createClient();
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function onConfirm() {
    setBusy(true);
    setError("");

    const res = await fetch("/api/delete-account", { method: "POST" });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setError(body.error ?? "Something went wrong.");
      setBusy(false);
      return;
    }

    await supabase.auth.signOut({ scope: "local" });
    router.replace("/");
    router.refresh();
  }

  return (
    <div className="mt-10 max-w-xl border-t pt-6">
      <h2 className="text-lg font-semibold">Delete account</h2>
      <p className="mt-1 text-sm text-gray-600">
        This permanently deletes your account and profile (name, major, courses and
        interests) and signs you out. You can sign in again later to start a new profile.
      </p>

      {!confirming ? (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className="mt-4 w-full rounded-lg border border-red-700 px-4 py-3 text-base text-red-700 sm:w-auto"
        >
          Delete my account
        </button>
      ) : (
        <div className="mt-4 rounded-lg border border-red-300 bg-red-50 p-4">
          <p className="font-semibold">Are you sure?</p>
          <p className="mt-1 text-sm text-gray-700">This can&apos;t be undone.</p>
          <div className="mt-3 flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              onClick={onConfirm}
              disabled={busy}
              className="w-full rounded-lg bg-red-700 px-4 py-3 text-base font-semibold text-white disabled:opacity-60 sm:w-auto"
            >
              {busy ? "Deleting..." : "Yes, delete"}
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              disabled={busy}
              className="w-full rounded-lg border bg-white px-4 py-3 text-base sm:w-auto"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {error && <p className="mt-3 text-red-700">Could not delete: {error}</p>}
    </div>
  );
}