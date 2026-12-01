"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

type Course = { code: string; title: string };

export default function AskForm({ userId, courses }: { userId: string; courses: Course[] }) {
  const router = useRouter();
  const [course, setCourse] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!course || !title.trim()) {
      setMessage("Pick a course and write a question title.");
      return;
    }
    setBusy(true);
    setMessage("");

    // Send the question to our server route. It checks the question with Gemini before saving it.
    const res = await fetch("/api/questions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ course_code: course, title: title.trim(), body: body.trim() }),
    });
    const data = await res.json().catch(() => ({}));

    if (!res.ok || !data.id) {
      setMessage(data.error ?? "Could not post your question.");
      setBusy(false);
      return;
    }
    router.push(`/questions/${data.id}`);
  }

  const field = "mt-1 w-full rounded-lg border px-3 py-3 text-base";
  return (
    <form onSubmit={onSubmit} className="mt-6 max-w-xl space-y-5 pb-10">
      <div>
        <label htmlFor="course" className="block text-sm font-medium">Course</label>
        <select id="course" value={course} onChange={(e) => setCourse(e.target.value)} className={field}>
          <option value="">Select a course</option>
          {courses.map((c) => (
            <option key={c.code} value={c.code}>{c.code} — {c.title}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="title" className="block text-sm font-medium">Question</label>
        <input id="title" value={title} onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. How heavy is the workload?" className={field} />
      </div>
      <div>
        <label htmlFor="body" className="block text-sm font-medium">Details (optional)</label>
        <textarea id="body" value={body} onChange={(e) => setBody(e.target.value)}
          rows={5} className={field} />
      </div>
      <button type="submit" disabled={busy}
        className="w-full rounded-lg bg-red-700 px-4 py-3 text-base font-semibold text-white disabled:opacity-60 sm:w-auto">
        {busy ? "Posting..." : "Post question"}
      </button>
      {message && <p className="text-red-700">{message}</p>}
    </form>
  );
}