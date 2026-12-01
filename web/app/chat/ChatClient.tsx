"use client";
import { useEffect, useRef, useState } from "react";

type Source = {
  title: string;
  url: string | null;
  kind: "official" | "student" | "community";
};
type Msg = { id: number; role: "user" | "assistant"; text: string; sources?: Source[] };

// Turns whatever /api/chat returns into { text, sources }.
// If your route uses different field names, change them here.
function parseResponse(data: any): { text: string; sources: Source[] } {
  const text: string = data.answer ?? data.reply ?? data.message ?? data.text ?? "";
  const raw = data.sources ?? data.citations ?? [];
  const sources: Source[] = (Array.isArray(raw) ? raw : []).map((s: any) => {
    const url: string | null = s.url ?? s.source_url ?? s.link ?? null;
    const t = String(s.type ?? s.source_type ?? s.kind ?? "").toLowerCase();
    const kind: Source["kind"] =
      t === "official" || t === "student" || t === "community"
        ? t
        : url && url.includes("wisc.edu")
          ? "official"
          : "student";
    return { title: s.title ?? s.name ?? s.course_code ?? url ?? "Source", url, kind };
  });
  return { text, sources };
}

const BADGE: Record<Source["kind"], { label: string; cls: string }> = {
  official: { label: "Official", cls: "border-blue-200 bg-blue-50 text-blue-800" },
  student: { label: "Student", cls: "border-green-200 bg-green-50 text-green-800" },
  community: { label: "Community", cls: "border-purple-200 bg-purple-50 text-purple-800" },
};

export default function ChatClient() {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);
  const nextId = useRef(1);

  // scroll to the newest message
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading, error]);

  async function send(e: React.FormEvent) {
    e.preventDefault(); // Enter in the text box submits this form
    const message = input.trim();
    if (!message || loading) return;

    setInput("");
    setError("");
    setMessages((m) => [...m, { id: nextId.current++, role: "user", text: message }]);
    setLoading(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);

      const { text, sources } = parseResponse(data);
      setMessages((m) => [
        ...m,
        {
          id: nextId.current++,
          role: "assistant",
          text: text || "Sorry, I got an empty answer. Try rephrasing.",
          sources,
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mt-4 flex h-[calc(100dvh-16rem)] min-h-[22rem] max-w-2xl flex-col rounded-lg border">
      {/* message list */}
      <div className="flex-1 space-y-4 overflow-y-auto p-3 sm:p-4">
        {messages.length === 0 && !loading && (
          <p className="text-sm text-gray-500">
            Ask about CS courses, prerequisites, or what upperclassmen say about a class.
          </p>
        )}

        {messages.map((m) => (
          <div key={m.id} className={m.role === "user" ? "flex justify-end" : "flex justify-start"}>
            <div className="max-w-[85%]">
              <div
                className={
                  m.role === "user"
                    ? "whitespace-pre-wrap rounded-2xl bg-red-700 px-4 py-2 text-base text-white"
                    : "whitespace-pre-wrap rounded-2xl bg-gray-100 px-4 py-2 text-base text-gray-900"
                }
              >
                {m.text}
              </div>

              {m.role === "assistant" && m.sources && m.sources.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {m.sources.map((s, i) => {
                    const b = BADGE[s.kind];
                    const chip = `inline-flex items-center gap-1 rounded-full border px-2 py-1 text-xs ${b.cls}`;
                    return s.url ? (
                      <a key={i} href={s.url} target="_blank" rel="noopener noreferrer" className={`${chip} underline`}>
                        <strong>{b.label}</strong> · {s.title}
                      </a>
                    ) : (
                      <span key={i} className={chip}>
                        <strong>{b.label}</strong> · {s.title}
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ))}

        {loading && (
          <div className="flex justify-start">
            <div className="animate-pulse rounded-2xl bg-gray-100 px-4 py-2 text-gray-600">
              Thinking...
            </div>
          </div>
        )}

        {error && (
          <p className="rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">
            Could not get an answer: {error}
          </p>
        )}

        <div ref={bottomRef} />
      </div>

      {/* input bar */}
      <form onSubmit={send} className="flex gap-2 border-t p-3">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask a question..."
          className="min-w-0 flex-1 rounded-lg border px-3 py-3 text-base"
          aria-label="Your question"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="rounded-lg bg-red-700 px-4 py-3 text-base font-semibold text-white disabled:opacity-50"
        >
          Send
        </button>
      </form>
    </div>
  );
}