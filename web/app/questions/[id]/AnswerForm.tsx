"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "../../../lib/supabase/client";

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
  const supabase = createClient();
  const router = useRouter();
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<"idle" | "done" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim()) return;
    setBusy(true);
    setStatus("idle");

    const { error } = await supabase.from("answers").insert({
      question_id: questionId,
      author_id: userId,
      course_code: courseCode,
      body: body.trim(),
      author_year: authorYear,
      approved: false, // saved as not approved
      source: "site",
    });

    setBusy(false);
    if (error) {
      setErrorMsg(error.message);
      setStatus("error");
    } else {
      setBody("");
      setStatus("done");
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
      {status === "done" && (
        <p className="text-green-700">Thanks! Your answer will show up once it&apos;s approved.</p>
      )}
      {status === "error" && <p className="text-red-700">Could not submit: {errorMsg}</p>}
    </form>
  );
}