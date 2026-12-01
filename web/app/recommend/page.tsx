
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createClient } from "../../lib/supabase/server";
import RecommendClient from "./recommend-client";

async function RecommendContent() {
  await connection();

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/auth");
  }

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("major, year")
    .eq("id", user.id)
    .maybeSingle();

  if (error) {
    return (
      <main className="mx-auto max-w-3xl px-6 py-10">
        <p className="text-red-600">
          We couldn't load your profile. Please try again.
        </p>
      </main>
    );
  }

  if (!profile?.major?.trim() || !profile?.year?.trim()) {
    return (
      <main className="mx-auto max-w-3xl px-6 py-10">
        <h1 className="text-3xl font-bold">
          Complete Your Profile First
        </h1>

        <p className="mt-4 text-gray-600">
          Add your major and year so we can suggest relevant courses.
        </p>

        <Link
          href="/profile/edit"
          className="mt-6 inline-block rounded-lg bg-red-700 px-5 py-3 font-semibold text-white hover:bg-red-800"
        >
          Complete Profile
        </Link>
      </main>
    );
  }

  return <RecommendClient />;
}

export default function RecommendPage() {
  return (
    <Suspense fallback={<p className="p-8">Loading...</p>}>
      <RecommendContent />
    </Suspense>
  );
}
