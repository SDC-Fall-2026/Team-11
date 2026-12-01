import Link from "next/link";
import { connection } from "next/server";
import { createClient } from "../../lib/supabase/server";

export default async function RecentQuestions() {
  await connection();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return <p className="mt-2 text-gray-500">Sign in to see recent questions.</p>;
  }

  const { data: questions } = await supabase
    .from("questions")
    .select("id, title, course_code, created_at")
    .order("created_at", { ascending: false })
    .limit(5);

  if (!questions || questions.length === 0) {
    return <p className="mt-2 text-gray-500">No questions yet. Be the first to ask one.</p>;
  }

  return (
    <ul className="mt-2 space-y-2">
      {questions.map((q) => (
        <li key={q.id}>
          <Link href={`/questions/${q.id}`} className="block rounded-lg border px-4 py-3 hover:bg-gray-50">
            <span className="font-semibold">{q.course_code}</span> — {q.title}
          </Link>
        </li>
      ))}
    </ul>
  );
}