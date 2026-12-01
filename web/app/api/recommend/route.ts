import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { GoogleGenAI } from "@google/genai";
import { computeEligibility } from "@/lib/eligibility";

const MODELS = [process.env.CHAT_MODEL || "gemini-3.7-flash", "gemini-3.7-flash", "gemini-3.5-flash-lite"]
  .filter((m, i, all) => all.indexOf(m) === i);

const DISCLAIMER =
  "These are suggestions from PeerConnect, not official advice. Check with your academic advisor before you enroll.";

type Pick = { code: string; title: string; reason: string };

function norm(code: string) {
  return code.toUpperCase().replace(/\s+/g, " ").trim();
}

function toList(value: unknown, max = 60): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((x): x is string => typeof x === "string")
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, max);
}

function describe(countsToward: unknown) {
  if (Array.isArray(countsToward)) return countsToward.join(", ");
  return countsToward ? String(countsToward) : "";
}

async function askGemini(prompt: string): Promise<string | null> {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
  for (const model of MODELS) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await ai.models.generateContent({
          model,
          contents: prompt,
          config: { responseMimeType: "application/json", temperature: 0.2 },
        });
        return res.text ?? null;
      } catch (err) {
        const status = (err as { status?: number }).status;
        if (status === 404) break; // model not available, try the next one
        await new Promise((r) => setTimeout(r, 1500)); // busy, wait and retry
      }
    }
  }
  return null;
}

export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: 'Send JSON like {"completed": ["CS 200"], "current": [], "interests": ["AI"]}' },
      { status: 400 }
    );
  }

  const completed = toList(body.completed);
  const current = toList(body.current);
  const interests = toList(body.interests, 10);
  const major =
    typeof body.major === "string" && body.major.trim() ? body.major.trim() : "Computer Sciences";

  const db = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    { auth: { persistSession: false } }
  );

  // 1. Load the course data
  const [courses, prereqs, requirements] = await Promise.all([
    db.from("courses").select("*"),
    db.from("prereqs").select("*"),
    db.from("requirements").select("*"),
  ]);
  if (courses.error || prereqs.error || requirements.error) {
    const detail = courses.error?.message || prereqs.error?.message || requirements.error?.message;
    return NextResponse.json(
      { error: "Couldn't load course data.", ...(process.env.NODE_ENV !== "production" && { detail }) },
      { status: 500 }
    );
  }

  // 2. Code decides what they can take
  const result = computeEligibility(
    { completed, current, major },
    { courses: courses.data, prereqs: prereqs.data, requirements: requirements.data }
  );

  if (result.eligibleCourses.length === 0) {
    return NextResponse.json({ picks: [], pickedBy: "none", ...result, disclaimer: DISCLAIMER });
  }

  const eligibleByCode = new Map(result.eligibleCourses.map((c) => [norm(c.code), c]));

  // 3. Grab student reviews for the eligible courses
  const reviews = await db
    .from("chunks")
    .select("course_code, content")
    .eq("source_type", "community")
    .in("course_code", result.eligibleCourses.map((c) => c.code));
  const reviewText = (reviews.data ?? [])
    .map((r) => r.content.slice(0, 700))
    .join("\n\n");

  // 4. AI picks from the eligible list and explains
  const prompt = `You help UW-Madison CS underclassmen choose courses for next semester.

Pick up to 3 courses from the ELIGIBLE list. Use the course codes exactly as written there. Never pick anything else.
Prefer courses that fill an unmet requirement. Use the student's interests if they gave any.
For each pick, write one or two short, friendly sentences on why. You may mention what students say from REVIEWS, but say "students say". Don't invent prerequisites, workloads or facts that aren't given here.
Return JSON only, like: {"picks":[{"code":"CS 300","reason":"..."}]}

STUDENT
Completed: ${completed.join(", ") || "nothing yet"}
Taking now: ${current.join(", ") || "nothing"}
Interests: ${interests.join(", ") || "not given"}

ELIGIBLE
${JSON.stringify(result.eligibleCourses)}

UNMET REQUIREMENTS
${JSON.stringify(result.unmetRequirements)}

REVIEWS
${reviewText || "none"}`;

  let picks: Pick[] = [];
  const raw = await askGemini(prompt);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as { picks?: { code?: unknown; reason?: unknown }[] };
      const seen = new Set<string>();
      for (const p of parsed.picks ?? []) {
        if (typeof p.code !== "string") continue;
        const course = eligibleByCode.get(norm(p.code));
        if (!course || seen.has(course.code)) continue; // 5. throw out anything not eligible
        seen.add(course.code);
        picks.push({
          code: course.code,
          title: course.title,
          reason: typeof p.reason === "string" ? p.reason.slice(0, 400) : "",
        });
        if (picks.length === 3) break;
      }
    } catch {
      picks = [];
    }
  }

  // 6. Backup if the AI failed: code picks courses that fill requirements first
  let pickedBy = "ai";
  if (picks.length === 0) {
    pickedBy = "backup";
    picks = [...result.eligibleCourses]
      .sort((a, b) => Number(!!describe(b.countsToward)) - Number(!!describe(a.countsToward)))
      .slice(0, 3)
      .map((c) => ({
        code: c.code,
        title: c.title,
        reason: describe(c.countsToward)
          ? `Counts toward: ${describe(c.countsToward)}.`
          : "You meet the prerequisites for this course.",
      }));
  }

  return NextResponse.json({ picks, pickedBy, ...result, disclaimer: DISCLAIMER });
}