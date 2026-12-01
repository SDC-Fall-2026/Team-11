import DeleteAccountButton from "../DeleteAccountButton";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createClient } from "../../../lib/supabase/server";
import ProfileForm from "../ProfileForm";

export default function EditProfilePage() {
  return (
    <div>
      <Link href="/profile" className="text-sm text-gray-600 underline">
        ← Back to profile
      </Link>
      <h1 className="mt-2 text-3xl font-bold">Edit profile</h1>

      <Suspense fallback={<p className="mt-4">Loading...</p>}>
        <EditContent />
      </Suspense>
    </div>
  );
}

async function EditContent() {
  await connection();

  const supabase = await createClient();

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    redirect("/auth");
  }

  const [{ data: profile }, { data: courses }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase.from("courses").select("code, title").order("code"),
  ]);

  return (
    <>
      <ProfileForm userId={user.id} profile={profile} courses={courses ?? []} />
      <DeleteAccountButton />
    </>
  );
}