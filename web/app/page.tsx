import RecentQuestions from "./components/RecentQuestions";
import { Suspense } from "react";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";

async function CourseList() {
  await connection();

  const supabase = await createClient();
  const { data: courses, error } = await supabase
    .from("courses")
    .select("code, title")
    .order("code");

  if (error) {
    return (
      <p className="mt-4 text-red-600">
        Could not load courses: {error.message}
      </p>
    );
  }

  if (!courses || courses.length === 0) {
    return <p className="mt-4 text-gray-600">No courses found.</p>;
  }

  return (
    <ul className="mt-4 space-y-2">
      {courses.map((course) => (
        <li key={course.code} className="rounded border border-gray-200 p-3">
          <span className="font-semibold">{course.code}</span> — {course.title}
        </li>
      ))}
    </ul>
  );
}

export default function HomePage() {
  return (
    <div>
      <h1 className="text-3xl font-bold">Home</h1>
      <p className="mt-4 text-gray-600">
        Placeholder: a short description of PeerConnect and a sign-in button
        will go here.
      </p>

      <section className="mt-8">
        <h2 className="text-xl font-semibold">Recent questions</h2>
        <Suspense fallback={<p className="mt-2 text-gray-500">Loading questions…</p>}>
          <RecentQuestions />
        </Suspense>
      </section>

      <h2 className="mt-8 text-xl font-semibold">Courses</h2>

      <Suspense fallback={<p className="mt-4 text-gray-500">Loading courses…</p>}>
        <CourseList />
      </Suspense>
    </div>
  );
}