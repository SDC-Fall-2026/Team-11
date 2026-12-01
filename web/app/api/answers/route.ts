import { NextResponse } from "next/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { GoogleGenAI } from "@google/genai";
import { guard } from "@/lib/guard";

const CHECK_MODEL = process.env.CHECK_MODEL || "gemini-3.5-flash-lite";

type Decision = "approve" | "pending" | "reject";
type Verdict = { decision: Decision; reason: string };

async function checkAnswer(course: string, question: string | null, answer: string): Promise<Verdict | null> {
  const prompt = `You review answers and advice that UW-Madison students post on PeerConnect, a site where CS underclassmen get advice from upperclassmen about courses. Approved answers are shown to other students and may be used by a chatbot, so be careful.

APPROVE: honest, on-topic advice or experiences about the course, workload, studying, what to take, or CS at UW. Short or casual answers are fine if they actually respond.
REJECT: spam or ads, insults or harassment, sexual content, personal info (phone numbers, emails, addresses, student IDs), help with cheating (sharing exam answers or homework solutions), or nothing to do with the question or course.
PENDING (a person will review it): harsh claims about a named professor or TA, claims about official rules or prerequisites that look wrong, or anything you're unsure about.

Return JSON only: {"decision": "approve" or "pending" or "reject", "reason": "if rejected, one short friendly sentence telling the student why"}

Course: ${course}
Question: ${question ?? "none (general advice about the course)"}
Answer: ${answer}`;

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
  const check = await guard("answer");
  if ("response" in check) return check.response;
  if (!check.userId) {
    return NextResponse.json({ error: "Please sign in to post an answer." }, { status: 401 });
  }
  const userId = check.userId;

  // 2. Read and clean the form
  let input: Record<string, unknown>;
  try {
    input = await req.json();
  } catch {
    return NextResponse.json({ error: "Something went wrong. Try again." }, { status: 400 });
  }
  const text = typeof input.body === "string" ? input.body.trim() : "";
  const questionId = typeof input.question_id === "number" ? input.question_id : null;
  let course = typeof input.course_code === "string" ? input.course_code.trim() : "";

  if (!text) {
    return NextResponse.json({ error: "Write something first." }, { status: 400 });
  }
  if (text.length > 3000) {
    return NextResponse.json({ error: "That's a bit long. Keep it under 3000 characters." }, { status: 400 });
  }

  const admin = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY)!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );

  // 3. If it's answering a question, get the question for context
  let questionTitle: string | null = null;
  if (questionId !== null) {
    const { data: q } = await admin
      .from("questions")
      .select("title, course_code")
      .eq("id", questionId)
      .maybeSingle();
    if (!q) {
      return NextResponse.json({ error: "That question doesn't exist anymore." }, { status: 404 });
    }
    questionTitle = q.title;
    course = q.course_code ?? course;
  }

  if (!course) {
    return NextResponse.json({ error: "Pick a course." }, { status: 400 });
  }
  const { data: found } = await admin.from("courses").select("code").eq("code", course).maybeSingle();
  if (!found) {
    return NextResponse.json({ error: "Pick a course from the list." }, { status: 400 });
  }

  // 4. Their year comes from their profile, not the browser
  const { data: profile } = await admin
    .from("profiles")
    .select("year, completed_courses")
    .eq("id", userId)
    .maybeSingle();

  // Same rule Sasha had: you can only answer about courses you've completed
  const norm = (c: string) => c.toUpperCase().replace(/\s+/g, " ").trim();
  const completed: string[] = (profile?.completed_courses ?? []).map(norm);
  if (!completed.includes(norm(course))) {
    return NextResponse.json(
      { error: "You can only answer questions about courses you've completed. Add it to your profile first." },
      { status: 400 }
    );
  }

  // 5. Ask Gemini. If it fails, a person reviews it.
  const verdict = await checkAnswer(course, questionTitle, text);
  const decision: Decision = verdict?.decision ?? "pending";

  if (decision === "reject") {
    return NextResponse.json({ error: verdict?.reason || "This can't be posted." }, { status: 400 });
  }

  // 6. Save it
  const { error } = await admin.from("answers").insert({
    question_id: questionId,
    author_id: userId,
    course_code: course,
    body: text,
    author_year: profile?.year != null ? String(profile.year) : null,
    approved: decision === "approve",
    source: "site",
  });

  if (error) {
    return NextResponse.json(
      { error: "Could not post your answer.", ...(process.env.NODE_ENV !== "production" && { detail: error.message }) },
      { status: 500 }
    );
  }

  return NextResponse.json({ status: decision === "approve" ? "approved" : "pending" });
}