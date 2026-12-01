import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createClient } from "../../lib/supabase/server";
import ChatClient from "./ChatClient";

export default function ChatPage() {
  return (
    <div>
      <h1 className="text-3xl font-bold">Chat</h1>
      <p className="mt-1 text-sm text-gray-600">
        Course help is not official advising. Always check your plan with an academic advisor.
      </p>

      <Suspense fallback={<p className="mt-4">Loading...</p>}>
        <ChatGate />
      </Suspense>
    </div>
  );
}

async function ChatGate() {
  await connection();

  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  // same rule as the profile pages: signed-out users go to sign in
  if (error || !user) {
    redirect("/auth");
  }

  return <ChatClient />;
}