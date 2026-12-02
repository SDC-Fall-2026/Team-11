"use client";

import { useEffect, useState } from "react";
import { createClient } from "../../../lib/supabase/client";

type Followup = {
  id: number;
  parent_id: number | null;
  author_id: string | null;
  body: string;
  created_at: string;
};

export default function AdviceFollowups({
  adviceId,
  userId,
}: {
  adviceId: string | number;
  userId: string;
}) {
  const supabase = createClient();

  const [items, setItems] = useState<Followup[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [body, setBody] = useState("");
  const [replyTo, setReplyTo] = useState<number | null>(null);
  const [replyBody, setReplyBody] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function load() {
    const { data, error } = await supabase
      .from("advice_followups")
      .select("id, parent_id, author_id, body, created_at")
      .eq("advice_id", adviceId)
      .order("created_at", { ascending: true });

    if (error) {
      setError("Could not load the discussion.");
      setLoading(false);
      return;
    }

    const rows = (data ?? []) as Followup[];
    setItems(rows);

    const ids = [
      ...new Set(rows.map((r) => r.author_id).filter(Boolean)),
    ] as string[];

    if (ids.length) {
      const { data: profiles } = await supabase
        .from("public_profile_names")
        .select("id, display_name")
        .in("id", ids);

      const map: Record<string, string> = {};
      (profiles ?? []).forEach((p) => {
        map[p.id] = p.display_name || "Student";
      });
      setNames(map);
    }

    setLoading(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adviceId]);

  async function post(message: string, parentId: number | null) {
    if (!message.trim() || busy) return;

    setBusy(true);
    setError("");

    const { error } = await supabase.from("advice_followups").insert({
      advice_id: adviceId,
      parent_id: parentId,
      author_id: userId,
      body: message.trim(),
    });

    setBusy(false);

    if (error) {
      setError("Could not post. Try again.");
      return;
    }

    setBody("");
    setReplyBody("");
    setReplyTo(null);
    await load();
  }

  async function remove(id: number) {
    if (!window.confirm("Delete this comment? Replies under it will be deleted too.")) {
      return;
    }

    setError("");

    const { error } = await supabase
      .from("advice_followups")
      .delete()
      .eq("id", id)
      .eq("author_id", userId);

    if (error) {
      setError("Could not delete this comment.");
      return;
    }

    await load();
  }

  function thread(parentId: number | null, depth: number) {
    return items
      .filter((item) => item.parent_id === parentId)
      .map((item) => (
        <div
          key={item.id}
          className={`mt-3 rounded-lg border p-3 ${
            depth > 0 ? "ml-4 bg-gray-50" : ""
          }`}
        >
          <p className="whitespace-pre-wrap text-sm">{item.body}</p>

          <p className="mt-2 text-xs text-gray-500">
            {(item.author_id && names[item.author_id]) || "Student"} ·{" "}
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
                onClick={() => remove(item.id)}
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
                post(replyBody, item.id);
              }}
              className="mt-3 space-y-2"
            >
              <textarea
                value={replyBody}
                onChange={(e) => setReplyBody(e.target.value)}
                rows={3}
                maxLength={3000}
                placeholder="Write your reply..."
                className="w-full rounded-lg border px-3 py-2 text-base"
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

          {thread(item.id, depth + 1)}
        </div>
      ));
  }

  return (
    <section className="mt-8 border-t pt-6 pb-10">
      <h2 className="text-lg font-semibold">Follow-up discussion</h2>
      <p className="mt-1 text-sm text-gray-600">
        Ask a follow-up question or reply to another student.
      </p>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          post(body, null);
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

      {error && <p className="mt-3 text-sm text-red-700">{error}</p>}

      {loading ? (
        <p className="mt-4 text-sm text-gray-500">Loading discussion...</p>
      ) : items.length === 0 ? (
        <p className="mt-4 text-sm text-gray-500">
          No follow-ups yet. Start the discussion!
        </p>
      ) : (
        <div className="mt-2">{thread(null, 0)}</div>
      )}
    </section>
  );
}