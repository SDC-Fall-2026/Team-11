"use client";
import { useState } from "react";
import { createClient } from "../../lib/supabase/client";
import CoursePicker, { type Course } from "./CoursePicker";

type Profile = {
  display_name: string | null;
  major: string | null;
  year: string | null;
  role: string | null;
  completed_courses: string[] | null;
  current_courses: string[] | null;
  interests: string[] | null;
} | null;

const MAJORS = ["Computer Sciences", "Data Science", "Statistics", "Information Science", "Undecided"];
const YEARS = ["Freshman", "Sophomore", "Junior", "Senior"];
const INTERESTS = ["AI", "Systems", "Data", "Web", "Security", "Theory"];

export default function ProfileForm({
  userId,
  profile,
  courses,
}: {
  userId: string;
  profile: Profile;
  courses: Course[];
}) {
  const supabase = createClient();

  const [name, setName] = useState(profile?.display_name ?? "");
  const [major, setMajor] = useState(profile?.major ?? "");
  const [year, setYear] = useState(profile?.year ?? "");
  const [role, setRole] = useState(profile?.role ?? "underclassman");
  const [completed, setCompleted] = useState<string[]>(profile?.completed_courses ?? []);
  const [current, setCurrent] = useState<string[]>(profile?.current_courses ?? []);
  const [interests, setInterests] = useState<string[]>(profile?.interests ?? []);

  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");

  // any edit clears the "Saved" message
  const touch = () => setStatus("idle");

  function toggleInterest(item: string) {
    touch();
    setInterests((prev) =>
      prev.includes(item) ? prev.filter((i) => i !== item) : [...prev, item]
    );
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatus("saving");

    // upsert = insert the row if it's new, update it if it exists (matched on id)
    const { error } = await supabase.from("profiles").upsert({
      id: userId,
      display_name: name.trim(),
      major,
      year,
      role,
      completed_courses: completed,
      current_courses: current,
      interests,
    });

    if (error) {
      setErrorMsg(error.message);
      setStatus("error");
    } else {
      setStatus("saved");
    }
  }

  const field = "mt-1 w-full rounded-lg border px-3 py-3 text-base"; // text-base stops iPhone zoom

  return (
    <form onSubmit={onSubmit} className="mt-6 max-w-xl space-y-6 pb-10">
      <div>
        <label htmlFor="name" className="block text-sm font-medium">Name</label>
        <input
          id="name"
          value={name}
          onChange={(e) => { touch(); setName(e.target.value); }}
          className={field}
        />
      </div>

      <div>
        <label htmlFor="major" className="block text-sm font-medium">Major</label>
        <select
          id="major"
          value={major}
          onChange={(e) => { touch(); setMajor(e.target.value); }}
          className={field}
        >
          <option value="">Select a major</option>
          {MAJORS.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
      </div>

      <div>
        <label htmlFor="year" className="block text-sm font-medium">Year</label>
        <select
          id="year"
          value={year}
          onChange={(e) => { touch(); setYear(e.target.value); }}
          className={field}
        >
          <option value="">Select a year</option>
          {YEARS.map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
      </div>

      <fieldset>
        <legend className="text-sm font-medium">I am an</legend>
        <div className="mt-1 flex gap-3">
          {["underclassman", "upperclassman"].map((r) => (
            <label
              key={r}
              className={`flex-1 rounded-lg border px-3 py-3 text-center text-base ${
                role === r ? "border-red-700 bg-red-50 font-semibold" : ""
              }`}
            >
              <input
                type="radio"
                name="role"
                value={r}
                checked={role === r}
                onChange={() => { touch(); setRole(r); }}
                className="sr-only"
              />
              {r}
            </label>
          ))}
        </div>
      </fieldset>

      <CoursePicker
        label="Courses I've finished"
        courses={courses}
        selected={completed}
        hidden={current}
        onChange={(v) => { touch(); setCompleted(v); }}
      />

      <CoursePicker
        label="Courses I'm taking now"
        courses={courses}
        selected={current}
        hidden={completed}
        onChange={(v) => { touch(); setCurrent(v); }}
      />

      <fieldset>
        <legend className="text-sm font-medium">Interests</legend>
        <div className="mt-1 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {INTERESTS.map((i) => (
            <label key={i} className="flex items-center gap-2 rounded-lg border px-3 py-3 text-base">
              <input
                type="checkbox"
                checked={interests.includes(i)}
                onChange={() => toggleInterest(i)}
                className="h-5 w-5"
              />
              {i}
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <button
          type="submit"
          disabled={status === "saving"}
          className="w-full rounded-lg bg-red-700 px-4 py-3 text-base font-semibold text-white disabled:opacity-60 sm:w-auto"
        >
          {status === "saving" ? "Saving..." : "Save profile"}
        </button>
        {status === "saved" && <p className="mt-2 text-green-700">Saved ✓</p>}
        {status === "error" && <p className="mt-2 text-red-700">Could not save: {errorMsg}</p>}
      </div>
    </form>
  );
}