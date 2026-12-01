
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "../../../lib/supabase/client";

type Followup = {
  id: number;
  question_id: number;
  parent_id: number | null;
  author_id: string;
  body: string;
  created_at: string;
};

type PublicProfile = {
  id: string;
  display_name: string | null;
};

export default function FollowupSection({
  questionId,
  userId,
}: {
  questionId: number;
  userId: string;
}) {
  const supabase = createClient();
  const router = useRouter();

  const [followups, setFollowups] = useState<Followup[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [body, setBody] = useState("");
  const [replyTo, setReplyTo] = useState<number | null>(null);
  const [replyBody, setReplyBody] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function loadFollowups() {
    const { data, error } = await supabase
      .from("question_followups")
      .select("id, question_id, parent_id, author_id, body, created_at")
      .eq("question_id", questionId)
      .order("created_at", { ascending: true });

    if (error) {
      setError("Could not load follow-up discussions.");
      setLoading(false);
      return;
    }

    const rows = (data ?? []) as Followup[];
    setFollowups(rows);

    const authorIds = [...new Set(rows.map((item) => item.author_id))];

    if (authorIds.length > 0) {
      const { data: profiles } = await supabase
        .from("public_profile_names")
        .select("id, display_name")
        .in("id", authorIds);

      const nameMap: Record<string, string> = {};

      ((profiles ?? []) as PublicProfile[]).forEach((profile) => {
        nameMap[profile.id] = profile.display_name || "Student";
      });

      setNames(nameMap);
    } else {
      setNames({});
    }

    setLoading(false);
  }

  useEffect(() => {
    loadFollowups();
    // Load when the question changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [questionId]);

  async function submitFollowup(
    message: string,
    parentId: number | null
  ) {
    if (!message.trim() || busy) return;

    setBusy(true);
    setError("");

    const { error } = await supabase
      .from("question_followups")
      .insert({
        question_id: questionId,
        parent_id: parentId,
        author_id: userId,
        body: message.trim(),
      });

    setBusy(false);

    if (error) {
      setError(error.message);
      return;
    }

    setBody("");
    setReplyBody("");
    setReplyTo(null);

    await loadFollowups();
    router.refresh();
  }

  async function deleteFollowup(id: number) {
    const confirmed = window.confirm(
      "Are you sure you want to delete this follow-up?"
    );

    if (!confirmed) return;

    setError("");

    const { error } = await supabase
      .from("question_followups")
      .delete()
      .eq("id", id)
      .eq("author_id", userId);

    if (error) {
      setError("Could not delete this follow-up.");
      return;
    }

    await loadFollowups();
    router.refresh();
  }

  const topLevel = followups.filter((item) => item.parent_id === null);

  function renderReplies(parentId: number, depth = 0) {
    return followups
      .filter((item) => item.parent_id === parentId)
      .map((item) => (
        <div
          key={item.id}
          className={`mt-3 rounded-lg border bg-gray-50 p-3 ${
            depth > 0 ? "ml-4" : ""
          }`}
        >
          <p className="whitespace-pre-wrap text-sm">{item.body}</p>

          <p className="mt-2 text-xs text-gray-500">
            {names[item.author_id] || "Student"} ·{" "}
            {new Date(item.created_at).toLocaleString()}
          </p>

          <div className="mt-2 flex flex-wrap gap-4 text-xs">
            <button
              type="button"
              onClick={() => {
                setReplyTo(item.id);
                setReplyBody("");
              }}
              className="text-red-700 underline"
            >
              Reply
            </button>

            {item.author_id === userId && (
              <button
                type="button"
                onClick={() => deleteFollowup(item.id)}
                className="text-red-700 underline"
              >
                Delete
              </button>
            )}
          </div>

          {replyTo === item.id && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitFollowup(replyBody, item.id);
              }}
              className="mt-3 space-y-2"
            >
              <textarea
                value={replyBody}
                onChange={(e) => setReplyBody(e.target.value)}
                rows={3}
                maxLength={3000}
                placeholder="Write your reply..."
                className="w-full rounded-lg border px-3 py-2 text-sm"
              />

              <div className="flex gap-3">
                <button
                  type="submit"
                  disabled={busy || !replyBody.trim()}
                  className="rounded-lg bg-red-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {busy ? "Posting..." : "Post reply"}
                </button>

                <button
                  type="button"
                  onClick={() => setReplyTo(null)}
                  className="text-sm underline"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          {renderReplies(item.id, depth + 1)}
        </div>
      ));
  }

  return (
    <section className="mt-8 border-t pt-6 pb-10">
      <h2 className="text-lg font-semibold">
        Follow-up discussion
      </h2>

      <p className="mt-1 text-sm text-gray-600">
        Ask a follow-up question or reply to another student.
      </p>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          submitFollowup(body, null);
        }}
        className="mt-4 space-y-3"
      >
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={4}
          maxLength={3000}
          placeholder="Write a follow-up question or comment..."
          className="w-full rounded-lg border px-3 py-3 text-base"
        />

        <button
          type="submit"
          disabled={busy || !body.trim()}
          className="rounded-lg bg-red-700 px-4 py-3 text-sm font-semibold text-white disabled:opacity-60"
        >
          {busy ? "Posting..." : "Post follow-up"}
        </button>
      </form>

      {error && (
        <p className="mt-3 text-sm text-red-700">{error}</p>
      )}

      {loading ? (
        <p className="mt-4 text-sm text-gray-500">
          Loading discussion...
        </p>
      ) : topLevel.length === 0 ? (
        <p className="mt-4 text-sm text-gray-500">
          No follow-ups yet. Start the discussion!
        </p>
      ) : (
        <div className="mt-4 space-y-4">
          {topLevel.map((item) => (
            <div key={item.id} className="rounded-lg border p-4">
              <p className="whitespace-pre-wrap">{item.body}</p>

              <p className="mt-2 text-xs text-gray-500">
                {names[item.author_id] || "Student"} ·{" "}
                {new Date(item.created_at).toLocaleString()}
              </p>

              <div className="mt-2 flex gap-4 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setReplyTo(item.id);
                    setReplyBody("");
                  }}
                  className="text-red-700 underline"
                >
                  Reply
                </button>

                {item.author_id === userId && (
                  <button
                    type="button"
                    onClick={() => deleteFollowup(item.id)}
                    className="text-red-700 underline"
                  >
                    Delete
                  </button>
                )}
              </div>

              {replyTo === item.id && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    submitFollowup(replyBody, item.id);
                  }}
                  className="mt-3 space-y-2"
                >
                  <textarea
                    value={replyBody}
                    onChange={(e) => setReplyBody(e.target.value)}
                    rows={3}
                    maxLength={3000}
                    placeholder="Write your reply..."
                    className="w-full rounded-lg border px-3 py-2 text-sm"
                  />

                  <div className="flex gap-3">
                    <button
                      type="submit"
                      disabled={busy || !replyBody.trim()}
                      className="rounded-lg bg-red-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-60"
                    >
                      {busy ? "Posting..." : "Post reply"}
                    </button>

                    <button
                      type="button"
                      onClick={() => setReplyTo(null)}
                      className="text-sm underline"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              {renderReplies(item.id)}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
