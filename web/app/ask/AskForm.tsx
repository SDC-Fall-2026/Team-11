
"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "../../lib/supabase/client";

type Course = {
  code: string;
  title: string;
};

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
  const [duplicate, setDuplicate] =
    useState<ExistingQuestion | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();

    setMessage("");
    setDuplicate(null);

    if (!course || !title.trim()) {
      setMessage("Please select a course and enter a question.");
      return;
    }

    setBusy(true);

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
      (question) =>
        normalizeQuestion(question.title) ===
        normalizeQuestion(title)
    );

    if (match) {
      setDuplicate(match);
      setMessage("This question may already exist!");
      setBusy(false);
      return;
    }

    // Send it to our server route, which checks it with Gemini before saving
    const res = await fetch("/api/questions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ course_code: course, title: title.trim(), body: body.trim() }),
    });
    const data = await res.json().catch(() => ({}));

    setBusy(false);

    if (!res.ok || !data.id) {
      setMessage(data.error ?? "Could not post your question.");
      return;
    }

    router.push(`/questions/${data.id}`);
    router.refresh();
  }

  const field =
    "mt-1 w-full rounded-lg border px-3 py-3 text-base";

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <div>
        <label htmlFor="course" className="font-medium">
          Course
        </label>

        <select
          id="course"
          className={field}
          value={course}
          onChange={(e) => setCourse(e.target.value)}
          required
        >
          <option value="">Choose a course</option>

          {courses.map((item) => (
            <option key={item.code} value={item.code}>
              {item.code} — {item.title}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="title" className="font-medium">
          Question
        </label>

        <input
          id="title"
          className={field}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="What would you like to ask?"
          required
        />
      </div>

      <div>
        <label htmlFor="body" className="font-medium">
          Details (optional)
        </label>

        <textarea
          id="body"
          className={field}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Add more details about your question..."
          rows={5}
        />
      </div>

      {message && (
        <p className="text-sm text-red-600">{message}</p>
      )}

      {duplicate && (
        <p className="text-sm">
          A similar question already exists.{" "}
          <Link
            href={`/questions/${duplicate.id}`}
            className="font-medium underline"
          >
            View existing question
          </Link>
        </p>
      )}

      <button
        type="submit"
        disabled={busy}
        className="rounded-lg bg-blue-600 px-5 py-3 font-medium text-white disabled:opacity-50"
      >
        {busy ? "Submitting..." : "Post Question"}
      </button>
    </form>
  );
}
