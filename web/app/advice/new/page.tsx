
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "../../../lib/supabase/client";

type Course = {
  code: string;
  title: string;
};

export default function NewAdvicePage() {
  const supabase = createClient();
  const router = useRouter();

  const [courses, setCourses] = useState<Course[]>([]);
  const [course, setCourse] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    async function loadCourses() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.push("/auth");
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("completed_courses")
        .eq("id", user.id)
        .single();

      if (profileError) {
        setMessage("Could not load your profile. Please try again.");
        setLoading(false);
        return;
      }

      const completedCourses: string[] =
        profile?.completed_courses ?? [];

      if (completedCourses.length === 0) {
        setMessage(
          "Add completed courses to your profile before submitting advice."
        );
        setLoading(false);
        return;
      }

      const { data: courseData, error: courseError } = await supabase
        .from("courses")
        .select("code, title")
        .in("code", completedCourses)
        .order("code");

      if (courseError) {
        setMessage("Could not load courses. Please try again.");
      } else {
        setCourses(courseData ?? []);
      }

      setLoading(false);
    }

    loadCourses();
  }, [router, supabase]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMessage("");

    if (!course || !title.trim() || !body.trim()) {
      setMessage("Please select a course and complete both text fields.");
      return;
    }

    setBusy(true);

    const res = await fetch("/api/advice", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ course_code: course, title: title.trim(), body: body.trim() }),
    });
    const data = await res.json().catch(() => ({}));

    setBusy(false);

    if (!res.ok) {
      setMessage(data.error ?? "Could not submit your advice.");
      return;
    }

    setMessage(
      data.status === "approved"
        ? "Thanks! Your advice is posted."
        : "Thanks! Your advice will show up once it's reviewed."
    );

    setCourse("");
    setTitle("");
    setBody("");

    setTimeout(() => router.push("/ask"), 1200);
  }

  const field =
    "mt-2 w-full rounded-lg border border-gray-300 px-3 py-3 text-base";

  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <Link
        href="/ask"
        className="text-sm text-gray-600 underline"
      >
        ← Back to Ask & Advice
      </Link>

      <h1 className="mt-5 text-3xl font-bold">
        Give Advice
      </h1>

      <p className="mt-2 text-gray-600">
        Share what you learned in a course to help other students.
        Your advice can be a standalone post, even if nobody has
        asked a question about it.
      </p>

      {loading ? (
        <p className="mt-6">Loading your courses...</p>
      ) : (
        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <div>
            <label className="font-medium" htmlFor="course">
              Course
            </label>

            <select
              id="course"
              className={field}
              value={course}
              onChange={(e) => setCourse(e.target.value)}
              required
            >
              <option value="">Choose a course</option>
              {courses.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.code} — {item.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="font-medium" htmlFor="title">
              Advice title
            </label>

            <input
              id="title"
              className={field}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Example: This course was harder than expected"
              maxLength={150}
              required
            />
          </div>

          <div>
            <label className="font-medium" htmlFor="body">
              Your advice
            </label>

            <textarea
              id="body"
              className={field}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Share tips, things you wish you knew, or what helped you succeed..."
              rows={7}
              required
            />
          </div>

          {message && (
            <p className="text-sm text-gray-700">
              {message}
            </p>
          )}

          <button
            type="submit"
            disabled={busy || loading || courses.length === 0}
            className="rounded-lg bg-blue-600 px-5 py-3 font-medium text-white disabled:opacity-50"
          >
            {busy ? "Submitting..." : "Submit Advice"}
          </button>
        </form>
      )}
    </main>
  );
}
