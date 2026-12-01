
import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "../../../lib/supabase/server";
import AskForm from "../AskForm";

export default function NewQuestionPage() {
  return (
    <main className="mx-auto max-w-2xl">
      <Link
        href="/ask"
        className="text-sm text-gray-600 underline"
      >
        ← Back to Ask & Advice
      </Link>

      <h1 className="mt-5 text-3xl font-bold">
        Ask a Question
      </h1>

      <p className="mt-2 text-gray-600">
        Choose a course and ask your fellow students for help.
      </p>

      <Suspense fallback={<p className="mt-6">Loading...</p>}>
        <QuestionForm />
      </Suspense>
    </main>
  );
}

async function QuestionForm() {
  await connection();

  const supabase = await createClient();

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) redirect("/auth");

  const { data: courses } = await supabase
    .from("courses")
    .select("code, title")
    .order("code");

  return (
    <AskForm
      userId={user.id}
      courses={courses ?? []}
    />
  );
}
