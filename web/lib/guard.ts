import { NextResponse } from "next/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

export const LIMITS = { chat: 40, recommend: 20, question: 10, answer: 20, advice: 10 } as const;
type Kind = keyof typeof LIMITS;

const LIMIT_WORDS: Record<Kind, string> = {
  chat: "chat messages",
  recommend: "recommendation loads",
  question: "questions",
  answer: "answers",
  advice: "advice posts",
};

type GuardResult = { userId: string | null } | { response: NextResponse };

// Checks sign-in, wisc.edu email and today's limit.
// Returns the user's id if they can go ahead, or a response to send back if not.
export async function guard(kind: Kind): Promise<GuardResult> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    // Localhost only: let curl tests through without signing in
    if (process.env.NODE_ENV !== "production") return { userId: null };
    return { response: NextResponse.json({ error: "Please sign in first." }, { status: 401 }) };
  }

  if (!user.email?.toLowerCase().endsWith("@wisc.edu")) {
    return {
      response: NextResponse.json(
        { error: "PeerConnect is only for UW-Madison students. Sign in with your wisc.edu account." },
        { status: 403 }
      ),
    };
  }

  const admin = createAdminClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY)!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );

  const { data: allowed, error } = await admin.rpc("use_quota", {
    p_user: user.id,
    p_kind: kind,
    p_limit: LIMITS[kind],
  });

  if (error) {
    console.error("Usage limit error:", error);
    return { response: NextResponse.json({ error: "Something went wrong. Try again." }, { status: 500 }) };
  }
  if (!allowed) {
    return {
      response: NextResponse.json(
        { error: `You've hit today's limit of ${LIMITS[kind]} ${LIMIT_WORDS[kind]}. Try again tomorrow!` },
        { status: 429 }
      ),
    };
  }

  return { userId: user.id };
}