
import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createClient } from "../../lib/supabase/server";

export default function ProfilePage() {
  return (
    <div>
      <h1 className="text-3xl font-bold">Profile</h1>

      <Suspense fallback={<p className="mt-4">Loading profile...</p>}>
        <ProfileContent />
      </Suspense>
    </div>
  );
}

async function ProfileContent() {
  await connection();

  const supabase = await createClient();

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    redirect("/auth");
  }

  return (
    <>
      <p className="mt-4 text-gray-600">
        Placeholder: major, year, and courses taken will go here.
      </p>

      <p className="mt-4">
        Signed in as: {user.email}
      </p>
    </>
  );
}
