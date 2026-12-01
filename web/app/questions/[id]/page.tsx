
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { createClient } from "../../../lib/supabase/server";
import AnswerForm from "./AnswerForm";
import FollowupSection from "./FollowupSection";

type Params = Promise<{ id: string }>;

export default function QuestionPage({ params }: { params: Params }) {
  return (
    <div>
      <Link href="/ask" className="text-sm text-gray-600 underline">
        ← All questions
      </Link>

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

  if (!Number.isInteger(qid) || qid <= 0) notFound();

  const supabase = await createClient();

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) redirect("/auth");

  const [
    { data: question },
    { data: answers },
    { data: profile },
  ] = await Promise.all([
    supabase
      .from("questions")
      .select("*")
      .eq("id", qid)
      .maybeSingle(),

    supabase
      .from("answers")
      .select("*")
      .eq("question_id", qid)
      .order("created_at", { ascending: true }),

    supabase
      .from("profiles")
      .select("completed_courses, year")
      .eq("id", user.id)
      .maybeSingle(),
  ]);

  if (!question) notFound();

  const authorIds = [
    question.author_id,
    ...(answers ?? []).map((a) => a.author_id),
  ].filter((value): value is string => Boolean(value));

  const uniqueAuthorIds = [...new Set(authorIds)];

  const { data: publicProfiles } = uniqueAuthorIds.length
    ? await supabase
        .from("public_profile_names")
        .select("id, display_name")
        .in("id", uniqueAuthorIds)
    : { data: [] };

  const names = new Map(
    (publicProfiles ?? []).map((p) => [
      p.id,
      p.display_name || "Student",
    ])
  );

  const approved = (answers ?? []).filter((a) => a.approved);

  const mine = (answers ?? []).filter(
    (a) => !a.approved && a.author_id === user.id
  );

  const canAdvise = (
    profile?.completed_courses ?? []
  ).includes(question.course_code);

  return (
    <div className="mt-3 max-w-xl">
      <span className="rounded-full bg-red-50 px-3 py-1 text-sm text-red-800">
        {question.course_code}
      </span>

      <h1 className="mt-3 text-2xl font-bold">
        {question.title}
      </h1>

      <p className="mt-2 text-sm text-gray-500">
        Asked by {names.get(question.author_id) ?? "Student"}
        {" · "}
        {new Date(question.created_at).toLocaleDateString()}
      </p>

      {question.body && (
        <p className="mt-3 whitespace-pre-wrap text-gray-800">
          {question.body}
        </p>
      )}

      {question.author_id === user.id && (
        <form
          action="/questions/delete"
          method="POST"
          className="mt-3"
        >
          <input
            type="hidden"
            name="questionId"
            value={question.id}
          />
          <button
            type="submit"
            className="text-sm text-red-700 underline"
          >
            Delete your question
          </button>
        </form>
      )}

      <h2 className="mt-8 text-lg font-semibold">
        Advice
      </h2>

      {approved.length === 0 && (
        <p className="mt-2 text-gray-500">
          No approved advice yet.
        </p>
      )}

      <ul className="mt-2 space-y-3">
        {approved.map((a) => (
          <li key={a.id} className="rounded-lg border p-3">
            <p className="whitespace-pre-wrap">{a.body}</p>

            <p className="mt-2 text-xs text-gray-500">
              {names.get(a.author_id) ?? "Student"}
              {" · Took this course"}
              {a.author_year ? ` · ${a.author_year}` : ""}
            </p>

            {a.author_id === user.id && (
              <form
                action="/answers/delete"
                method="POST"
                className="mt-2"
              >
                <input
                  type="hidden"
                  name="answerId"
                  value={a.id}
                />
                <button
                  type="submit"
                  className="text-xs text-red-700 underline"
                >
                  Delete your advice
                </button>
              </form>
            )}
          </li>
        ))}
      </ul>

      {mine.length > 0 && (
        <div className="mt-6">
          <h2 className="text-lg font-semibold">
            Your advice (waiting for approval)
          </h2>

          <ul className="mt-2 space-y-3">
            {mine.map((a) => (
              <li
                key={a.id}
                className="rounded-lg border border-dashed p-3"
              >
                <p className="whitespace-pre-wrap">{a.body}</p>

                <p className="mt-2 text-xs text-gray-500">
                  Pending approval
                </p>

                <form
                  action="/answers/delete"
                  method="POST"
                  className="mt-2"
                >
                  <input
                    type="hidden"
                    name="answerId"
                    value={a.id}
                  />
                  <button
                    type="submit"
                    className="text-xs text-red-700 underline"
                  >
                    Delete your advice
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-8 border-t pt-6 pb-10">
        <h2 className="text-lg font-semibold">
          Give advice
        </h2>

        {canAdvise ? (
          <AnswerForm
            questionId={question.id}
            courseCode={question.course_code}
            userId={user.id}
            authorYear={profile?.year ?? null}
          />
        ) : (
          <p className="mt-2 text-sm text-gray-600">
            You can give advice once {question.course_code} is in your{" "}
            <Link href="/profile/edit" className="underline">
              Courses finished
            </Link>.
          </p>
        )}
      </div>

      <FollowupSection
        questionId={question.id}
        userId={user.id}
      />
    </div>
  );
}
