"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export default function AnswerForm({
  questionId,
  courseCode,
  userId,
  authorYear,
}: {
  questionId: number;
  courseCode: string | null;
  userId: string;
  authorYear: string | null;
}) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<"idle" | "approved" | "pending" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim()) return;
    setBusy(true);
    setStatus("idle");

    const res = await fetch("/api/answers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question_id: questionId, course_code: courseCode, body: body.trim() }),
    });
    const data = await res.json().catch(() => ({}));

    setBusy(false);
    if (!res.ok) {
      setErrorMsg(data.error ?? "Could not submit your answer.");
      setStatus("error");
    } else {
      setBody("");
      setStatus(data.status === "approved" ? "approved" : "pending");
      router.refresh();
    }
  }

  return (
    <form onSubmit={onSubmit} className="mt-3 space-y-3">
      <textarea
        value={body}
        onChange={(e) => { setBody(e.target.value); setStatus("idle"); }}
        rows={5}
        placeholder="Share what you wish you knew..."
        className="w-full rounded-lg border px-3 py-3 text-base"
      />
      <button
        type="submit"
        disabled={busy || !body.trim()}
        className="w-full rounded-lg bg-red-700 px-4 py-3 text-base font-semibold text-white disabled:opacity-60 sm:w-auto"
      >
        {busy ? "Submitting..." : "Submit answer"}
      </button>
      {status === "approved" && (
        <p className="text-green-700">Thanks! Your answer is posted.</p>
      )}
      {status === "pending" && (
        <p className="text-green-700">Thanks! Your answer will show up once it&apos;s reviewed.</p>
      )}
      {status === "error" && <p className="text-red-700">{errorMsg}</p>}
    </form>
  );
}