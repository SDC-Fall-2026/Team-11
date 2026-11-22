// Tests computeEligibility with 5 pretend students, using the real data in Supabase.
// Run from the web folder:  node --env-file=.env.local scripts/test-eligibility.mjs
import { createClient } from "@supabase/supabase-js";
import { computeEligibility } from "../lib/eligibility.ts";

const db = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
);

async function load(table, columns) {
  const { data, error } = await db.from(table).select(columns);
  if (error) throw new Error(`Couldn't read ${table}: ${error.message}`);
  if (!data.length) throw new Error(`${table} is empty. Did the CSV import and read policy work?`);
  return data;
}

const data = {
  courses: await load("courses", "code, title"),
  prereqs: await load("prereqs", "course_code, group_no, option_code"),
  requirements: await load("requirements", "major, category, course_code, needed_count"),
};
console.log(`Loaded ${data.courses.length} courses, ${data.prereqs.length} prereqs, ${data.requirements.length} requirements.\n`);

// Each pretend student, and the courses they SHOULD be able to take next (checked against the Guide).
const students = [
  { name: "1. Brand new freshman",
    completed: [], current: [],
    expect: ["CS 200", "CS 220", "CS 252"] },
  { name: "2. Freshman after CS 200 and Calc I",
    completed: ["CS 200", "MATH 221"], current: [],
    expect: ["CS 220", "CS 240", "CS 252", "CS 300"] },
  { name: "3. Sophomore after CS 300, 252 and Calc II",
    completed: ["CS 200", "CS 300", "CS 252", "MATH 221", "MATH 222"], current: [],
    expect: ["CS 220", "CS 240", "CS 320", "CS 354", "CS 400"] },
  { name: "4. Sophomore currently in CS 354 and CS 400",
    completed: ["CS 200", "CS 300", "CS 252", "CS 240", "MATH 221", "MATH 222"], current: ["CS 354", "CS 400"],
    expect: ["CS 220", "CS 320", "CS 407", "CS 537", "CS 564", "CS 577"] },
  { name: "5. Junior with core done, linear algebra and stats",
    completed: ["CS 200", "CS 300", "CS 252", "CS 240", "CS 354", "CS 400", "MATH 221", "MATH 222", "MATH 340", "STAT 324"], current: [],
    expect: ["CS 220", "CS 320", "CS 407", "CS 532", "CS 537", "CS 540", "CS 564", "CS 577"] },
];

let passed = 0;
for (const s of students) {
  const result = computeEligibility({ completed: s.completed, current: s.current, major: "Computer Sciences" }, data);
  const got = result.eligibleCourses.map((c) => c.code).sort();
  const want = [...s.expect].sort();
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) passed++;

  console.log(`${ok ? "PASS" : "FAIL"}  ${s.name}`);
  console.log(`   can take: ${got.join(", ") || "(none)"}`);
  if (!ok) {
    console.log(`   expected: ${want.join(", ")}`);
    console.log(`   extra:    ${got.filter((c) => !want.includes(c)).join(", ") || "-"}`);
    console.log(`   missing:  ${want.filter((c) => !got.includes(c)).join(", ") || "-"}`);
  }
  const counts = result.eligibleCourses.filter((c) => c.countsToward.length)
    .map((c) => `${c.code} -> ${c.countsToward.join(", ")}${c.needsCurrentCourse ? " (after current courses)" : ""}`);
  if (counts.length) console.log(`   counts toward major: ${counts.join(" | ")}`);
  console.log(`   still needed: ${result.unmetRequirements.map((r) => `${r.category} ${r.have}/${r.needed}`).join(", ")}\n`);
}
console.log(`${passed} of ${students.length} pretend students passed.`);
process.exit(passed === students.length ? 0 : 1);