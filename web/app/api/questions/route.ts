import { NextResponse } from "next/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { GoogleGenAI } from "@google/genai";
import { createClient } from "@/lib/supabase/server";
import { guard } from "@/lib/guard";

const CHECK_MODEL = process.env.CHECK_MODEL || "gemini-3.5-flash-lite";

type Verdict = { ok: boolean; reason: string };

async function checkQuestion(course: string, title: string, body: string): Promise<Verdict | null> {
  const prompt = `You review questions posted on PeerConnect, a site where UW-Madison CS underclassmen ask upperclassmen about courses.

ALLOW questions about courses, workload, difficulty, what to take, study tips, CS careers or student life at UW. Casual wording, slang and typos are fine.
REJECT: spam or ads, insults or harassment, sexual content, personal info (phone numbers, emails, addresses, student IDs), asking for exam answers or someone to do their homework, or anything unrelated to school or CS.

Return JSON only: {"ok": true or false, "reason": "if rejected, one short friendly sentence telling the student why"}

Course: ${course}
Question: ${title}
Details: ${body || "none"}`;

  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await ai.models.generateContent({
        model: CHECK_MODEL,
        contents: prompt,
        config: { responseMimeType: "application/json", temperature: 0 },
      });
      const parsed = JSON.parse(res.text ?? "") as Partial<Verdict>;
      if (typeof parsed.ok !== "boolean") return null;
      return { ok: parsed.ok, reason: typeof parsed.reason === "string" ? parsed.reason : "" };
    } catch {
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
  return null; // Gemini down or gave a weird answer
}

export async function POST(req: Request) {
  // 1. Who is posting? (uses Sasha's sign-in)
  const check = await guard("question");
  if ("response" in check) return check.response;
  if (!check.userId) {
    return NextResponse.json({ error: "Please sign in to ask a question." }, { status: 401 });
  }
  const user = { id: check.userId };

  // 2. Read and clean the form
  let input: Record<string, unknown>;
  try {
    input = await req.json();
  } catch {
    return NextResponse.json({ error: "Something went wrong. Try again." }, { status: 400 });
  }
  const course = typeof input.course_code === "string" ? input.course_code.trim() : "";
  const title = typeof input.title === "string" ? input.title.trim() : "";
  const body = typeof input.body === "string" ? input.body.trim() : "";

  if (!course || !title) {
    return NextResponse.json({ error: "Pick a course and write a question." }, { status: 400 });
  }
  if (title.length > 200 || body.length > 2000) {
    return NextResponse.json({ error: "That's a bit long. Keep the question under 200 characters and details under 2000." }, { status: 400 });
  }

  const admin = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    { auth: { persistSession: false } }
  );

  // 3. Make sure the course is real
  const { data: found } = await admin.from("courses").select("code").eq("code", course).maybeSingle();
  if (!found) {
    return NextResponse.json({ error: "Pick a course from the list." }, { status: 400 });
  }

  // 4. Ask Gemini if it's okay
  const verdict = await checkQuestion(course, title, body);
  if (!verdict) {
    return NextResponse.json({ error: "Our question checker is busy. Try again in a minute." }, { status: 503 });
  }
  if (!verdict.ok) {
    return NextResponse.json({ error: verdict.reason || "This question can't be posted." }, { status: 400 });
  }

  // 5. Save it
  const { data, error } = await admin
    .from("questions")
    .insert({ author_id: user.id, course_code: course, title, body: body || null })
    .select("id")
    .single();

  if (error || !data) {
    return NextResponse.json(
      { error: "Could not post your question.", ...(process.env.NODE_ENV !== "production" && { detail: error?.message }) },
      { status: 500 }
    );
  }
  return NextResponse.json({ id: data.id });
}