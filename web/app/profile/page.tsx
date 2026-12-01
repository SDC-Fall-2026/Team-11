
import Link from "next/link";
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

  const [{ data: profile }, { data: courses }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase.from("courses").select("code, title"),
  ]);

  const titleOf = (code: string) => courses?.find((c) => c.code === code)?.title;
  const isSetUp = !!(profile && (profile.display_name || profile.major || profile.year));

  return (
    <div className="max-w-xl">
      <p className="mt-2 text-sm text-gray-600">Signed in as {user.email}</p>

      <p className="mt-4 rounded-lg border bg-gray-50 p-3 text-sm text-gray-700">
        <strong>Privacy:</strong> Your profile is private. Only you can view or edit it.
        We use it only to tailor course suggestions. If you delete your account, your
        profile is permanently removed.
      </p>

      {!isSetUp && (
        <p className="mt-6 text-gray-700">You haven&apos;t set up your profile yet.</p>
      )}

      <dl className="mt-4">
        <Row label="Name" value={profile?.display_name} />
        <Row label="Major" value={profile?.major} />
        <Row label="Year" value={profile?.year} />
        <Row label="Role" value={profile?.role} />
      </dl>

      <CourseList
        label="Courses finished"
        codes={profile?.completed_courses ?? []}
        titleOf={titleOf}
      />
      <CourseList
        label="Courses taking now"
        codes={profile?.current_courses ?? []}
        titleOf={titleOf}
      />

      <div className="py-3">
        <p className="text-sm text-gray-500">Interests</p>
        {(profile?.interests ?? []).length > 0 ? (
          <div className="mt-1 flex flex-wrap gap-2">
            {(profile?.interests ?? []).map((i: string) => (
              <span key={i} className="rounded-full bg-red-50 px-3 py-1 text-sm text-red-800">
                {i}
              </span>
            ))}
          </div>
        ) : (
          <p className="mt-0.5 text-gray-400">Not set</p>
        )}
      </div>

      <Link
        href="/profile/edit"
        className="mt-6 block w-full rounded-lg bg-red-700 px-4 py-3 text-center text-base font-semibold text-white sm:inline-block sm:w-auto"
      >
        {isSetUp ? "Edit profile" : "Set up profile"}
      </Link>
    </div>
  );
}

function Row({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="border-b py-3">
      <dt className="text-sm text-gray-500">{label}</dt>
      <dd className="mt-0.5 text-base">
        {value || <span className="text-gray-400">Not set</span>}
      </dd>
    </div>
  );
}

function CourseList({
  label,
  codes,
  titleOf,
}: {
  label: string;
  codes: string[];
  titleOf: (code: string) => string | undefined;
}) {
  return (
    <div className="border-b py-3">
      <p className="text-sm text-gray-500">{label}</p>
      {codes.length > 0 ? (
        <ul className="mt-1 space-y-1">
          {codes.map((code) => (
            <li key={code} className="text-base">
              <span className="font-semibold">{code}</span>
              {titleOf(code) ? ` — ${titleOf(code)}` : ""}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-0.5 text-gray-400">None added</p>
      )}
    </div>
  );
}