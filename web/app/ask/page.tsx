
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createClient } from "../../lib/supabase/server";

export default function AskPage() {
  return (
    <main>
      <h1 className="text-3xl font-bold">Ask &amp; Advice</h1>
      <p className="mt-2 text-gray-600">
        Ask questions, share advice, and learn from other students.
      </p>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <Link
          href="/ask/new"
          className="rounded-xl bg-red-700 p-6 text-white shadow-sm transition hover:bg-red-800"
        >
          <span className="text-2xl">＋</span>
          <h2 className="mt-2 text-xl font-bold">Ask a Question</h2>
          <p className="mt-1 text-sm text-red-100">
            Choose a course and get help from other students.
          </p>
        </Link>

        <Link
          href="/advice/new"
          className="rounded-xl border border-red-200 p-6 shadow-sm transition hover:bg-red-50"
        >
          <span className="text-2xl">✎</span>
          <h2 className="mt-2 text-xl font-bold text-red-800">
            Give Advice
          </h2>
          <p className="mt-1 text-sm text-gray-600">
            Share your experience and help students in your courses.
          </p>
        </Link>
      </div>

      <Suspense fallback={<p className="mt-8">Loading posts...</p>}>
        <CommunityFeed />
      </Suspense>
    </main>
  );
}

async function CommunityFeed() {
  await connection();

  const supabase = await createClient();

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) redirect("/auth");

  const { data: questions, error: questionsError } = await supabase
    .from("questions")
    .select("id, author_id, title, body, course_code, created_at")
    .order("created_at", { ascending: false })
    .limit(100);

  if (questionsError) {
    return <p className="mt-8 text-red-700">Could not load questions.</p>;
  }

  return (
    <section className="mt-10 pb-10">
      <h2 className="text-2xl font-bold">Community posts</h2>
      <p className="mt-1 text-sm text-gray-600">
        Questions and advice from students, organized by course.
      </p>

      <div className="mt-5 flex flex-wrap gap-2">
        <span className="rounded-full bg-gray-100 px-3 py-1 text-sm">
          All posts
        </span>
        <span className="rounded-full bg-red-50 px-3 py-1 text-sm text-red-800">
          Questions
        </span>
        <span className="rounded-full bg-red-50 px-3 py-1 text-sm text-red-800">
          Advice
        </span>
        <span className="rounded-full bg-gray-100 px-3 py-1 text-sm">
          Newest first
        </span>
      </div>

      {!questions?.length ? (
        <p className="mt-6 rounded-xl border p-5 text-gray-500">
          No questions yet. Be the first to start a discussion!
        </p>
      ) : (
        <div className="mt-5 space-y-4">
          {questions.map((question) => (
            <article
              key={question.id}
              className="rounded-xl border p-5 shadow-sm"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-red-50 px-3 py-1 text-xs font-semibold text-red-800">
                  {question.course_code}
                </span>
                <span className="rounded-full bg-gray-100 px-3 py-1 text-xs">
                  Question
                </span>
              </div>

              <Link
                href={`/questions/${question.id}`}
                className="mt-3 block text-lg font-semibold hover:text-red-700"
              >
                {question.title}
              </Link>

              {question.body && (
                <p className="mt-2 whitespace-pre-wrap text-sm text-gray-600">
                  {question.body}
                </p>
              )}

              <div className="mt-4 flex items-center justify-between">
                <span className="text-xs text-gray-500">
                  {new Date(question.created_at).toLocaleDateString()}
                </span>

                <Link
                  href={`/questions/${question.id}`}
                  className="text-sm font-semibold text-red-700 underline"
                >
                  Open discussion →
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
