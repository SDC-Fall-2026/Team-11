
"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "../../lib/supabase/client";

type Course = { code: string; title: string };

type ExistingQuestion = {
  id: number;
  title: string;
  created_at: string;
};

function normalizeQuestion(value: string) {
  return value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

export default function AskForm({
  userId,
  courses,
}: {
  userId: string;
  courses: Course[];
}) {
  const supabase = createClient();
  const router = useRouter();

  const [course, setCourse] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [duplicate, setDuplicate] = useState<ExistingQuestion | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();

    setMessage("");
    setDuplicate(null);

    if (!course || !title.trim()) {
      setMessage("Please select a course and enter a question.");
      return;
    }

    setBusy(true);

    // Check existing questions in this course.
    const { data: existing, error: searchError } = await supabase
      .from("questions")
      .select("id, title, created_at")
      .eq("course_code", course)
      .limit(500);

    if (searchError) {
      setMessage("Could not check existing questions. Please try again.");
      setBusy(false);
      return;
    }

    const match = (existing ?? []).find(
      (q) => normalizeQuestion(q.title) === normalizeQuestion(title)
    );

    if (match) {
      setDuplicate(match);
      setMessage("This question may already exist!");
      setBusy(false);
      return;
    }

    const { data, error } = await supabase
      .from("questions")
      .insert({
        author_id: userId,
        course_code: course,
        title: title.trim(),
        body: body.trim() || null,
      })
      .select("id")
      .single();

    setBusy(false);

    if (error || !data) {
      setMessage(error?.message ?? "Could not post your question.");
      return;
    }

    router.push(`/questions/${data.id}`);
    router.refresh();
  }

  const field =
    "mt-1 w-full rounded-lg border px-3 py-3 text-base";

  return (
    <form onSubmit={onSubmit} className="mt-6 max-w-xl space-y-5 pb-10">
      <div>
        <label htmlFor="course" className="block text-sm font-medium">
          Course
        </label>

        <select
          id="course"
          value={course}
          onChange={(e) => {
            setCourse(e.target.value);
            setDuplicate(null);
            setMessage("");
          }}
          className={field}
        >
          <option value="">Select a course</option>

          {courses.map((c) => (
            <option key={c.code} value={c.code}>
              {c.code} — {c.title}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="title" className="block text-sm font-medium">
          Question
        </label>

        <input
          id="title"
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            setDuplicate(null);
            setMessage("");
          }}
          placeholder="e.g. How heavy is the workload?"
          className={field}
          maxLength={200}
        />
      </div>

      <div>
        <label htmlFor="body" className="block text-sm font-medium">
          Details (optional)
        </label>

        <textarea
          id="body"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={5}
          className={field}
        />
      </div>

      {duplicate && (
        <div className="rounded-lg border border-yellow-300 bg-yellow-50 p-4">
          <p className="font-semibold text-yellow-900">
            A question with the same title already exists!
          </p>

          <p className="mt-2 text-sm text-gray-800">
            {duplicate.title}
          </p>

          <Link
            href={`/questions/${duplicate.id}`}
            className="mt-2 inline-block font-medium text-red-700 underline"
          >
            View existing discussion →
          </Link>
        </div>
      )}

      {message && !duplicate && (
        <p className="text-sm text-red-700">{message}</p>
      )}

      <button
        type="submit"
        disabled={busy || !course || !title.trim()}
        className="w-full rounded-lg bg-red-700 px-4 py-3 text-base font-semibold text-white disabled:opacity-60 sm:w-auto"
      >
        {busy ? "Checking..." : "Post question"}
      </button>
    </form>
  );
}
