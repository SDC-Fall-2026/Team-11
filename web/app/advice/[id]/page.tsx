import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { createClient } from "../../../lib/supabase/server";
import AdviceFollowups from "./AdviceFollowups";

type Params = Promise<{ id: string }>;

export default function AdvicePage({ params }: { params: Params }) {
  return (
    <div>
      <Link href="/ask" className="text-sm text-gray-600 underline">
        ← Back to Ask &amp; Advice
      </Link>

      <Suspense fallback={<p className="mt-4">Loading...</p>}>
        <AdviceContent params={params} />
      </Suspense>
    </div>
  );
}

async function AdviceContent({ params }: { params: Params }) {
  await connection();

  const { id } = await params;

  const supabase = await createClient();

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) redirect("/auth");

  const { data: advice } = await supabase
    .from("advice_posts")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (!advice) notFound();

  const { data: authorRow } = advice.author_id
    ? await supabase
        .from("public_profile_names")
        .select("id, display_name")
        .eq("id", advice.author_id)
        .maybeSingle()
    : { data: null };

  const mine = advice.author_id === user.id;

  return (
    <div className="mt-3 max-w-xl">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-red-50 px-3 py-1 text-sm text-red-800">
          {advice.course_code}
        </span>
        <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-medium text-green-800">
          Advice
        </span>
        {!advice.approved && (
          <span className="rounded-full bg-yellow-100 px-3 py-1 text-xs font-medium text-yellow-800">
            Pending review (only you can see this)
          </span>
        )}
      </div>

      <h1 className="mt-3 text-2xl font-bold">{advice.title}</h1>

      <p className="mt-2 text-sm text-gray-500">
        {authorRow?.display_name || "Student"} · Took this course ·{" "}
        {new Date(advice.created_at).toLocaleDateString()}
      </p>

      <p className="mt-3 whitespace-pre-wrap text-gray-800">{advice.body}</p>

      {mine && (
        <form action="/advice/delete" method="POST" className="mt-3">
          <input type="hidden" name="adviceId" value={advice.id} />
          <button type="submit" className="text-sm text-red-700 underline">
            Delete your advice
          </button>
        </form>
      )}

      <AdviceFollowups adviceId={advice.id} userId={user.id} />
    </div>
  );
}