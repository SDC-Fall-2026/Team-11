import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { createClient } from "../../../lib/supabase/server";
import AnswerForm from "./AnswerForm";

type Params = Promise<{ id: string }>;

export default function QuestionPage({ params }: { params: Params }) {
  return (
    <div>
      <Link href="/" className="text-sm text-gray-600 underline">← Home</Link>
      <Suspense fallback={<p className="mt-4">Loading...</p>}>
        <QuestionContent params={params} />
      </Suspense>
    </div>
  );
}

async function QuestionContent({ params }: { params: Params }) {
  await connection();
  const { id } = await params;
  const qid = Number(id);
  if (!Number.isInteger(qid)) notFound();

  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) redirect("/auth");

  const [{ data: question }, { data: answers }, { data: profile }] = await Promise.all([
    supabase.from("questions").select("*").eq("id", qid).maybeSingle(),
    supabase.from("answers").select("*").eq("question_id", qid).order("created_at"),
    supabase.from("profiles").select("role, year").eq("id", user.id).maybeSingle(),
  ]);
  if (!question) notFound();

  const approved = (answers ?? []).filter((a) => a.approved);
  const mine = (answers ?? []).filter((a) => !a.approved && a.author_id === user.id);
  const isUpperclassman = profile?.role === "upperclassman";

  return (
    <div className="mt-3 max-w-xl">
      <span className="rounded-full bg-red-50 px-3 py-1 text-sm text-red-800">
        {question.course_code}
      </span>
      <h1 className="mt-3 text-2xl font-bold">{question.title}</h1>
      {question.body && <p className="mt-2 whitespace-pre-wrap text-gray-800">{question.body}</p>}

      <h2 className="mt-8 text-lg font-semibold">Answers</h2>
      {approved.length === 0 && (
        <p className="mt-2 text-gray-500">No approved answers yet.</p>
      )}
      <ul className="mt-2 space-y-3">
        {approved.map((a) => (
          <li key={a.id} className="rounded-lg border p-3">
            <p className="whitespace-pre-wrap">{a.body}</p>
            <p className="mt-2 text-xs text-gray-500">
              Upperclassman{a.author_year ? ` · ${a.author_year}` : ""}
            </p>
          </li>
        ))}
      </ul>

      {mine.length > 0 && (
        <div className="mt-6">
          <h2 className="text-lg font-semibold">Your answers (waiting for approval)</h2>
          <ul className="mt-2 space-y-3">
            {mine.map((a) => (
              <li key={a.id} className="rounded-lg border border-dashed p-3">
                <p className="whitespace-pre-wrap">{a.body}</p>
                <p className="mt-2 text-xs text-gray-500">Pending approval</p>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-8 border-t pt-6 pb-10">
        <h2 className="text-lg font-semibold">Answer this question</h2>
        {isUpperclassman ? (
          <AnswerForm
            questionId={question.id}
            courseCode={question.course_code}
            userId={user.id}
            authorYear={profile?.year ?? null}
          />
        ) : (
          <p className="mt-2 text-sm text-gray-600">
            Only upperclassmen can answer. Set your role to upperclassman in your profile.
          </p>
        )}
      </div>
    </div>
  );
}