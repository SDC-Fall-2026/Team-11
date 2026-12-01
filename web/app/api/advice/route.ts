import { NextResponse } from "next/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { GoogleGenAI } from "@google/genai";
import { guard } from "@/lib/guard";

const CHECK_MODEL = process.env.CHECK_MODEL || "gemini-3.5-flash-lite";

type Decision = "approve" | "pending" | "reject";
type Verdict = { decision: Decision; reason: string };

function norm(code: string) {
  return code.toUpperCase().replace(/\s+/g, " ").trim();
}

async function checkAdvice(course: string, title: string, advice: string): Promise<Verdict | null> {
  const prompt = `You review advice posts that UW-Madison students write on PeerConnect, a site where CS underclassmen get advice from upperclassmen about courses. Approved posts are shown to other students and may be used by a chatbot, so be careful.

APPROVE: honest, on-topic advice or experiences about the course, workload, studying, what to take, or CS at UW. Casual writing is fine.
REJECT: spam or ads, insults or harassment, sexual content, personal info (phone numbers, emails, addresses, student IDs), help with cheating (sharing exam answers or homework solutions), or nothing to do with the course.
PENDING (a person will review it): harsh claims about a named professor or TA, claims about official rules or prerequisites that look wrong, or anything you're unsure about.

Return JSON only: {"decision": "approve" or "pending" or "reject", "reason": "if rejected, one short friendly sentence telling the student why"}

Course: ${course}
Title: ${title}
Advice: ${advice}`;

  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await ai.models.generateContent({
        model: CHECK_MODEL,
        contents: prompt,
        config: { responseMimeType: "application/json", temperature: 0 },
      });
      const parsed = JSON.parse(res.text ?? "") as { decision?: unknown; reason?: unknown };
      if (parsed.decision !== "approve" && parsed.decision !== "pending" && parsed.decision !== "reject") {
        return null;
      }
      return {
        decision: parsed.decision,
        reason: typeof parsed.reason === "string" ? parsed.reason : "",
      };
    } catch {
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
  return null; // Gemini down or gave a weird answer
}

export async function POST(req: Request) {
  // 1. Signed in, wisc.edu, under today's limit
  const check = await guard("advice");
  if ("response" in check) return check.response;
  if (!check.userId) {
    return NextResponse.json({ error: "Please sign in to give advice." }, { status: 401 });
  }
  const userId = check.userId;

  // 2. Read and clean the form
  let input: Record<string, unknown>;
  try {
    input = await req.json();
  } catch {
    return NextResponse.json({ error: "Something went wrong. Try again." }, { status: 400 });
  }
  const course = typeof input.course_code === "string" ? input.course_code.trim() : "";
  const title = typeof input.title === "string" ? input.title.trim() : "";
  const text = typeof input.body === "string" ? input.body.trim() : "";

  if (!course || !title || !text) {
    return NextResponse.json({ error: "Please select a course and fill in both boxes." }, { status: 400 });
  }
  if (title.length > 150 || text.length > 3000) {
    return NextResponse.json(
      { error: "That's a bit long. Keep the title under 150 characters and the advice under 3000." },
      { status: 400 }
    );
  }

  const admin = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY)!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );

  // 3. They can only give advice on courses they've completed
  const { data: profile } = await admin
    .from("profiles")
    .select("completed_courses")
    .eq("id", userId)
    .maybeSingle();
  const completed: string[] = (profile?.completed_courses ?? []).map((c: string) => norm(c));
  if (!completed.includes(norm(course))) {
    return NextResponse.json(
      { error: "You can only give advice on courses you've completed. Add it to your profile first." },
      { status: 400 }
    );
  }

  // 4. Ask Gemini. If it fails, a person reviews it.
  const verdict = await checkAdvice(course, title, text);
  const decision: Decision = verdict?.decision ?? "pending";

  if (decision === "reject") {
    return NextResponse.json({ error: verdict?.reason || "This can't be posted." }, { status: 400 });
  }

  // 5. Save it
  const { error } = await admin.from("advice_posts").insert({
    author_id: userId,
    course_code: course,
    title,
    body: text,
    approved: decision === "approve",
  });

  if (error) {
    return NextResponse.json(
      { error: "Could not submit your advice.", ...(process.env.NODE_ENV !== "production" && { detail: error.message }) },
      { status: 500 }
    );
  }

  return NextResponse.json({ status: decision === "approve" ? "approved" : "pending" });
}