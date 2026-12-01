// The chatbot. The website sends POST /api/chat with {"message": "..."}
// and gets back {"answer": "...", "sources": [...]}.
import { GoogleGenAI } from "@google/genai";
import { createClient } from "@supabase/supabase-js";
import { guard } from "@/lib/guard";

const EMBED_MODEL = "gemini-embedding-001";
const CHAT_MODEL = process.env.CHAT_MODEL || "gemini-3.7-flash";
const COURSE_LIST_URL = "https://guide.wisc.edu/courses/comp_sci/";

type Chunk = {
  id: number;
  content: string;
  source_url: string;
  source_type: string;
  course_code: string | null;
};

// The rules Gemini has to follow. This is what keeps it honest.
const RULES = `You are PeerConnect's course helper for UW-Madison Computer Sciences students.
Answer ONLY using the numbered sources given with the question.
- Every answer that uses a source MUST cite it with single brackets, like [1] or [2], right after the fact it supports.
- If the sources don't answer the question, say you don't know, and suggest asking an academic advisor or posting the question for upperclassmen. Do not guess, and do not cite any sources in that case.
- Never make up course numbers, prerequisites, or requirements.
- Students are undergraduates. Leave out graduate/professional standing and Capstone Certificate routes unless the question asks about them.
- For degree requirements or what to enroll in, remind the student to confirm with their academic advisor.
- Keep answers short: a few sentences or a short list.
- Do not cite sources for the reminder to talk to an advisor.
- Sources that start with "Student reviews" are opinions from past students. Say "students say" when you use them, never present them as official rules, and never use them for prereqs or requirements.`;

// Find course numbers in the question, like "CS 400" or "comp sci 354".
function mentionedCourses(question: string): string[] {
  const codes = new Set<string>();
  for (const m of question.matchAll(/\b(?:CS|COMP\s*SCI)\s*(\d{3})\b/gi)) {
    codes.add(`CS ${m[1]}`);
  }
  return [...codes].slice(0, 3);
}

// Turn the question into 1536 numbers, the same way ingest.py did for the pages.
async function embedQuestion(ai: GoogleGenAI, question: string): Promise<number[]> {
  const res = await ai.models.embedContent({
    model: EMBED_MODEL,
    contents: question,
    config: { taskType: "RETRIEVAL_QUERY", outputDimensionality: 1536 },
  });
  const v = res.embeddings?.[0]?.values ?? [];
  const length = Math.sqrt(v.reduce((sum, x) => sum + x * x, 0)) || 1;
  return v.map((x) => x / length);
}

export async function POST(req: Request) {
  const check = await guard("chat");
  if ("response" in check) return check.response;
  // 1. Read the question.
  let message = "";
  try {
    const body = await req.json();
    message = typeof body?.message === "string" ? body.message.trim() : "";
  } catch {
    // bad JSON falls through to the check below
  }
  if (!message) {
    return Response.json({ error: 'Send a question like {"message": "..."}' }, { status: 400 });
  }
  if (message.length > 1000) {
    return Response.json({ error: "That question is too long. Keep it under 1000 characters." }, { status: 400 });
  }

  try {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
    const db = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SECRET_KEY!, // server only, never sent to the browser
      { auth: { persistSession: false } }
    );

    // 2. Find the 5 closest pieces with your match_chunks search.
    const vec = await embedQuestion(ai, message);
    const { data: matches, error } = await db.rpc("match_chunks", {
      query_embedding: vec,
      match_count: 5,
    });
    if (error) throw error;

    // 3. If the question names a course, also grab that course's own Guide listing.
    const courseListings: Chunk[] = [];
    for (const code of mentionedCourses(message)) {
      const { data } = await db
        .from("chunks")
        .select("id, content, source_url, source_type, course_code")
        .eq("course_code", code)
        .eq("source_url", COURSE_LIST_URL)
        .limit(1);
      if (data) courseListings.push(...(data as Chunk[]));
    }

    // Put course listings first and drop duplicates.
    const seen = new Set<number>();
    const sources: Chunk[] = [];
    for (const c of [...courseListings, ...((matches ?? []) as Chunk[])]) {
      if (!seen.has(c.id)) {
        seen.add(c.id);
        sources.push(c);
      }
    }

    // 4. Ask Gemini to answer from those sources only.
    const numbered = sources
      .map((c, i) => `[${i + 1}] (${c.source_url})\n${c.content}`)
      .join("\n\n");

    // Try the main model first. If Gemini says it's busy (503) or rate-limited (429),
    // wait a bit and try again, then fall back to lighter models.
    const models = [CHAT_MODEL, "gemini-3.7-flash", "gemini-3.5-flash-lite"]
      .filter((m, i, all) => all.indexOf(m) === i); // no duplicates
    let res;
    let lastError: unknown;
    for (const model of models) {
      for (let attempt = 1; attempt <= 2 && !res; attempt++) {
        try {
          res = await ai.models.generateContent({
            model,
            contents: `Question: ${message}\n\nSources:\n${numbered}`,
            config: { systemInstruction: RULES, temperature: 0.2 },
          });
          console.log(`chat answered with ${model}`);
        } catch (e) {
          lastError = e;
          const busy = /\b(503|429)\b|UNAVAILABLE|RESOURCE_EXHAUSTED/.test(String(e));
          const gone = /\b404\b|NOT_FOUND/.test(String(e));
          if (gone) break;                 // this model isn't available: try the next one
          if (!busy) throw e;              // a real bug: show it right away
          await new Promise((r) => setTimeout(r, 3000));
        }
      }
      if (res) break;
    }
    if (!res) throw lastError;
    const answer =
      res.text?.trim() || "Sorry, I couldn't come up with an answer. Try asking a different way.";

    // 5. Send back only the sources the answer cited, like [1] or [2, 5].
    // If it answered but forgot to cite, show the top 3 instead of none.
    const cited = new Set<number>();
    for (const m of answer.matchAll(/\[(\d+(?:\s*,\s*\d+)*)\]/g)) {
      m[1].split(",").forEach((n) => cited.add(Number(n.trim())));
    }
    const saidDontKnow = /\bI (don't|do not) know\b/i.test(answer);
    const keep = (n: number) =>
      cited.size > 0 ? cited.has(n) : !saidDontKnow && n <= 3;

    return Response.json({
      answer,
      sources: sources
        .map((c, i) => ({ c, n: i + 1 }))
        .filter(({ n }) => keep(n))
        .map(({ c, n }) => ({
          n,
          url: c.source_url,
          type: c.source_type,
          course_code: c.course_code,
        })),
    });
  } catch (err) {
    console.error("chat error:", err);
    return Response.json(
      {
        error: "Something went wrong answering that. Try again in a minute.",
        // only shows on your laptop, never on the live site
        detail: process.env.NODE_ENV !== "production" ? String(err) : undefined,
      },
      { status: 500 }
    );
  }
}