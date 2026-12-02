import { NextResponse } from "next/server";
import { createClient } from "../../../lib/supabase/server";

export async function POST(request: Request) {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.redirect(new URL("/auth", request.url), 303);
  }

  const formData = await request.formData();
  const adviceId = String(formData.get("adviceId") ?? "");

  if (adviceId) {
    await supabase
      .from("advice_posts")
      .delete()
      .eq("id", adviceId)
      .eq("author_id", user.id);
  }

  return NextResponse.redirect(new URL("/ask", request.url), 303);
}