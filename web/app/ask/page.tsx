import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createClient } from "../../lib/supabase/server";
import AskForm from "./AskForm";

export default function AskPage() {
  return (
    <div>
      <h1 className="text-3xl font-bold">Ask a question</h1>
      <p className="mt-1 text-sm text-gray-600">
        Ask about a course. Upperclassmen can answer, and approved answers show up on your question.
      </p>
      <Suspense fallback={<p className="mt-4">Loading...</p>}>
        <AskGate />
      </Suspense>
    </div>
  );
}

async function AskGate() {
  await connection();
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) redirect("/auth");

  const { data: courses } = await supabase.from("courses").select("code, title").order("code");
  return <AskForm userId={user.id} courses={courses ?? []} />;
}