
import { NextResponse } from "next/server";
import { createClient } from "../../../lib/supabase/server";

export async function POST(request: Request) {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.redirect(new URL("/auth", request.url));
  }

  const formData = await request.formData();
  const questionId = Number(formData.get("questionId"));

  if (!Number.isInteger(questionId) || questionId <= 0) {
    return NextResponse.redirect(new URL("/ask", request.url));
  }

  const { data: question, error: findError } = await supabase
    .from("questions")
    .select("id, author_id")
    .eq("id", questionId)
    .maybeSingle();

  if (findError || !question || question.author_id !== user.id) {
    return NextResponse.redirect(new URL("/ask", request.url));
  }

  const { error: deleteError } = await supabase
    .from("questions")
    .delete()
    .eq("id", questionId)
    .eq("author_id", user.id);

  if (deleteError) {
    return NextResponse.redirect(
      new URL(`/questions/${questionId}`, request.url)
    );
  }

  return NextResponse.redirect(new URL("/ask", request.url));
}
