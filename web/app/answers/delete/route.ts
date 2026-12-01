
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
  const answerId = Number(formData.get("answerId"));

  if (!Number.isInteger(answerId) || answerId <= 0) {
    return NextResponse.redirect(new URL("/ask", request.url));
  }

  const { data: answer, error: findError } = await supabase
    .from("answers")
    .select("id, author_id, question_id")
    .eq("id", answerId)
    .maybeSingle();

  if (findError || !answer || answer.author_id !== user.id) {
    return NextResponse.redirect(new URL("/ask", request.url));
  }

  const { error: deleteError } = await supabase
    .from("answers")
    .delete()
    .eq("id", answerId)
    .eq("author_id", user.id);

  if (deleteError) {
    return NextResponse.redirect(
      new URL(`/questions/${answer.question_id}`, request.url)
    );
  }

  return NextResponse.redirect(
    new URL(`/questions/${answer.question_id}`, request.url)
  );
}
