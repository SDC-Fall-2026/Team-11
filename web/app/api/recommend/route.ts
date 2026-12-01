import { NextResponse } from "next/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { GoogleGenAI } from "@google/genai";
import { createClient } from "@/lib/supabase/server";
import { computeEligibility } from "@/lib/eligibility";
import { guard } from "@/lib/guard";

const MODELS = [process.env.CHAT_MODEL || "gemini-3.7-flash", "gemini-3.7-flash", "gemini-3.5-flash-lite"]
  .filter((m, i, all) => all.indexOf(m) === i);

const DISCLAIMER =
  "These are suggestions from PeerConnect, not official advice. Requirements change, so check your plan with an academic advisor before you enroll.";

type Pick = { code: string; title: string; reason: string };
type Tip = { text: string; authorYear: string | null };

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

function asList(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String);
  return value ? [String(value)] : [];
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
  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  const admin = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY)!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );

  // 1. Figure out the student's courses
  let completed: string[];
  let current: string[];
  let interests: string[];
  let major: string;

  const testingMode = process.env.NODE_ENV !== "production" && Array.isArray(body.completed);

  if (testingMode) {
    // Localhost only: courses sent directly, for curl tests
    completed = toList(body.completed);
    current = toList(body.current);
    interests = toList(body.interests, 10);
    major = typeof body.major === "string" && body.major.trim() ? body.major.trim() : "Computer Sciences";
  } else {
    // Real site: use the signed-in student's saved profile
    const check = await guard("recommend");
    if ("response" in check) return check.response;
    if (!check.userId) {
      return NextResponse.json({ error: "Please sign in to see your recommendations." }, { status: 401 });
    }
    const user = { id: check.userId };
    const { data: profile } = await admin
      .from("profiles")
      .select("major, completed_courses, current_courses, interests")
      .eq("id", user.id)
      .maybeSingle();
    if (!profile) {
      return NextResponse.json({ error: "Fill out your profile first so we know which courses you've taken." }, { status: 404 });
    }
    if (!profile.major) {
      return NextResponse.json({ error: "Please add your major to your profile first." }, { status: 400 });
    }
    completed = toList(profile.completed_courses);
    current = toList(profile.current_courses);
    interests = toList(profile.interests, 10);
    major = profile.major;
  }

  // 2. Load course data and approved student tips
  const [courses, prereqs, requirements, answers] = await Promise.all([
    admin.from("courses").select("*"),
    admin.from("prereqs").select("*"),
    admin.from("requirements").select("*"),
    admin.from("answers").select("course_code, body, author_year").eq("approved", true),
  ]);
  if (courses.error || prereqs.error || requirements.error) {
    const detail = courses.error?.message || prereqs.error?.message || requirements.error?.message;
    return NextResponse.json(
      { error: "Couldn't load course data.", ...(process.env.NODE_ENV !== "production" && { detail }) },
      { status: 500 }
    );
  }

  // 3. Code decides what they can take
  const result = computeEligibility(
    { completed, current, major },
    { courses: courses.data, prereqs: prereqs.data, requirements: requirements.data }
  );

  // 4. Build the course cards Sasha's page expects
  const courseByCode = new Map((courses.data ?? []).map((c) => [norm(c.code), c]));

  const categoriesByCode = new Map<string, string[]>();
  for (const r of requirements.data ?? []) {
    if (r.major !== major) continue;
    const key = norm(r.course_code);
    const list = categoriesByCode.get(key) ?? [];
    if (!list.includes(r.category)) list.push(r.category);
    categoriesByCode.set(key, list);
  }

  const tipsByCode = new Map<string, Tip[]>();
  for (const a of answers.data ?? []) {
    if (!a.course_code || !a.body) continue;
    const key = norm(a.course_code);
    const list = tipsByCode.get(key) ?? [];
    list.push({ text: a.body, authorYear: a.author_year ?? null });
    tipsByCode.set(key, list);
  }

  function toCard(code: string, title: string, missing: string[][], afterCurrent: boolean) {
    const row = courseByCode.get(norm(code));
    return {
      code,
      title,
      credits: row?.credits != null ? String(row.credits) : null,
      termsOffered: row?.terms_offered ?? null,
      countsTowards: categoriesByCode.get(norm(code)) ?? [],
      sourceUrl: row?.source_url ?? null,
      missingPrerequisites: missing.map((group) => ({
        options: group.map((option) => ({
          code: option,
          title: courseByCode.get(norm(option))?.title ?? option,
        })),
      })),
      studentTips: tipsByCode.get(norm(code)) ?? [],
      afterCurrent,
    };
  }

  const recommended = result.eligibleCourses.map((c) => toCard(c.code, c.title, [], !!c.needsCurrentCourse));
  const otherCourses = result.blockedCourses.map((c) => toCard(c.code, c.title, c.missing ?? [], false));

  // 5. AI top picks, only from the eligible list
  let picks: Pick[] = [];
  let pickedBy = "none";

  if (result.eligibleCourses.length > 0) {
    const eligibleByCode = new Map(result.eligibleCourses.map((c) => [norm(c.code), c]));

    const reviews = await admin
      .from("chunks")
      .select("course_code, content")
      .eq("source_type", "community")
      .in("course_code", result.eligibleCourses.map((c) => c.code));
    const reviewText = (reviews.data ?? []).map((r) => r.content.slice(0, 700)).join("\n\n");

    const prompt = `You help UW-Madison CS underclassmen choose courses for next semester.

Pick up to 3 courses from the ELIGIBLE list. Use the course codes exactly as written there. Never pick anything else.
Prefer courses that fill an unmet requirement. Use the student's interests if they gave any.
For each pick, write one or two short, friendly sentences on why. You may mention what students say from REVIEWS, but say "students say". Don't invent prerequisites, workloads or facts that aren't given here.
If a course has needsCurrentCourse true, say it's for after they finish the courses they're taking now.
List picks in the order you'd recommend them, most foundational first. Someone who has taken nothing should usually start with an intro programming course and intro math.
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

    const raw = await askGemini(prompt);
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as { picks?: { code?: unknown; reason?: unknown }[] };
        const seen = new Set<string>();
        for (const p of parsed.picks ?? []) {
          if (typeof p.code !== "string") continue;
          const course = eligibleByCode.get(norm(p.code));
          if (!course || seen.has(course.code)) continue; // throw out anything not eligible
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

    pickedBy = "ai";
    if (picks.length === 0) {
      // Backup if the AI failed: courses that fill requirements first
      pickedBy = "backup";
      picks = [...result.eligibleCourses]
        .sort((a, b) => asList(b.countsToward).length - asList(a.countsToward).length)
        .slice(0, 3)
        .map((c) => ({
          code: c.code,
          title: c.title,
          reason: asList(c.countsToward).length
            ? `Counts toward: ${asList(c.countsToward).join(", ")}.`
            : "You meet the prerequisites for this course.",
        }));
    }
  }

  return NextResponse.json({
    picks,
    pickedBy,
    recommended,
    otherCourses,
    unmetRequirements: result.unmetRequirements,
    message:
      recommended.length === 0 && otherCourses.length === 0
        ? "No matching courses were found. Check that your profile's major matches our requirements data."
        : "",
    disclaimer: DISCLAIMER,
  });
}