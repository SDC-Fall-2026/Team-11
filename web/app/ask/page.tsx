import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createClient } from "../../lib/supabase/server";

type Filter = "all" | "questions" | "advice";

type Post = {
  key: string;
  kind: "question" | "advice";
  id: string;
  course_code: string;
  title: string;
  body: string | null;
  created_at: string;
  pending: boolean;
};

export default function AskPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string }>;
}) {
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
          <h2 className="mt-2 text-xl font-bold text-red-800">Give Advice</h2>
          <p className="mt-1 text-sm text-gray-600">
            Share your experience and help students in your courses.
          </p>
        </Link>
      </div>

      <Suspense fallback={<p className="mt-8">Loading posts...</p>}>
        <CommunityFeed searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function CommunityFeed({
  searchParams,
}: {
  searchParams: Promise<{ type?: string }>;
}) {
  await connection();

  const { type } = await searchParams;
  const filter: Filter =
    type === "questions" || type === "advice" ? type : "all";

  const supabase = await createClient();

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) redirect("/auth");

  const [questionsRes, adviceRes] = await Promise.all([
    filter === "advice"
      ? Promise.resolve({ data: [], error: null })
      : supabase
          .from("questions")
          .select("id, title, body, course_code, created_at")
          .order("created_at", { ascending: false })
          .limit(100),
    filter === "questions"
      ? Promise.resolve({ data: [], error: null })
      : supabase
          .from("advice_posts")
          .select("id, author_id, title, body, course_code, created_at, approved")
          .order("created_at", { ascending: false })
          .limit(100),
  ]);

  if (questionsRes.error) {
    return <p className="mt-8 text-red-700">Could not load questions.</p>;
  }

  const posts: Post[] = [
    ...(questionsRes.data ?? []).map((q) => ({
      key: `q-${q.id}`,
      kind: "question" as const,
      id: String(q.id),
      course_code: q.course_code,
      title: q.title,
      body: q.body,
      created_at: q.created_at,
      pending: false,
    })),
    ...(adviceRes.data ?? [])
      .filter((a) => a.approved || a.author_id === user.id)
      .map((a) => ({
        key: `a-${a.id}`,
        kind: "advice" as const,
        id: String(a.id),
        course_code: a.course_code,
        title: a.title,
        body: a.body,
        created_at: a.created_at,
        pending: !a.approved,
      })),
  ].sort(
    (x, y) =>
      new Date(y.created_at).getTime() - new Date(x.created_at).getTime()
  );

  const chip = (active: boolean) =>
    active
      ? "rounded-full bg-red-700 px-3 py-1 text-sm text-white"
      : "rounded-full bg-gray-100 px-3 py-1 text-sm hover:bg-red-50";

  return (
    <section className="mt-10 pb-10">
      <h2 className="text-2xl font-bold">Community posts</h2>
      <p className="mt-1 text-sm text-gray-600">
        Questions and advice from students, newest first.
      </p>

      <div className="mt-5 flex flex-wrap gap-2">
        <Link href="/ask" className={chip(filter === "all")}>
          All posts
        </Link>
        <Link href="/ask?type=questions" className={chip(filter === "questions")}>
          Questions
        </Link>
        <Link href="/ask?type=advice" className={chip(filter === "advice")}>
          Advice
        </Link>
      </div>

      {adviceRes.error && (
        <p className="mt-4 text-sm text-red-700">
          Could not load advice right now.
        </p>
      )}

      {posts.length === 0 ? (
        <p className="mt-6 rounded-xl border p-5 text-gray-500">
          Nothing here yet. Be the first to post!
        </p>
      ) : (
        <div className="mt-5 space-y-4">
          {posts.map((post) => {
            const href =
              post.kind === "question"
                ? `/questions/${post.id}`
                : `/advice/${post.id}`;

            return (
              <article
                key={post.key}
                className="rounded-xl border p-5 shadow-sm"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-red-50 px-3 py-1 text-xs font-semibold text-red-800">
                    {post.course_code}
                  </span>
                  <span
                    className={
                      post.kind === "advice"
                        ? "rounded-full bg-green-100 px-3 py-1 text-xs font-medium text-green-800"
                        : "rounded-full bg-gray-100 px-3 py-1 text-xs"
                    }
                  >
                    {post.kind === "advice" ? "Advice" : "Question"}
                  </span>
                  {post.pending && (
                    <span className="rounded-full bg-yellow-100 px-3 py-1 text-xs font-medium text-yellow-800">
                      Pending review (only you can see this)
                    </span>
                  )}
                </div>

                <Link
                  href={href}
                  className="mt-3 block text-lg font-semibold hover:text-red-700"
                >
                  {post.title}
                </Link>

                {post.body && (
                  <p className="mt-2 line-clamp-3 whitespace-pre-wrap text-sm text-gray-600">
                    {post.body}
                  </p>
                )}

                <div className="mt-4 flex items-center justify-between">
                  <span className="text-xs text-gray-500">
                    {new Date(post.created_at).toLocaleDateString()}
                    {post.kind === "advice" &&
                      " · From a student who took this course"}
                  </span>

                  <Link
                    href={href}
                    className="text-sm font-semibold text-red-700 underline"
                  >
                    Open discussion →
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}