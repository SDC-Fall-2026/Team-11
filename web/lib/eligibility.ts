// Works out what a student can take next, using the courses, prereqs and
// requirements tables. Code decides this, not AI, so suggestions stay honest.

export type Course = { code: string; title: string };
export type Prereq = { course_code: string; group_no: number; option_code: string };
export type Requirement = { major: string; category: string; course_code: string; needed_count: number };

export type EligibilityInput = {
  completed: string[];   // courses finished, like ["CS 200", "MATH 221"]
  current: string[];     // courses taking now (count as done, since this is for next semester)
  major: string;         // like "Computer Sciences"
};

export type EligibilityData = { courses: Course[]; prereqs: Prereq[]; requirements: Requirement[] };

export type EligibilityResult = {
  eligibleCourses: { code: string; title: string; countsToward: string[]; needsCurrentCourse: boolean }[];
  blockedCourses: { code: string; title: string; missing: string[][] }[];
  unmetRequirements: { category: string; needed: number; have: number }[];
};

// "cs 400 " -> "CS 400", so small typing differences still match.
const norm = (code: string) => code.trim().toUpperCase().replace(/\s+/g, " ");

export function computeEligibility(input: EligibilityInput, data: EligibilityData): EligibilityResult {
  const completed = new Set(input.completed.map(norm));
  const current = new Set(input.current.map(norm));
  const taken = new Set([...completed, ...current]);

  // 1. Which requirement categories are still unmet?
  const myReqs = data.requirements.filter((r) => norm(r.major) === norm(input.major));
  const categories = new Map<string, { needed: number; courses: Set<string> }>();
  for (const r of myReqs) {
    const cat = categories.get(r.category) ?? { needed: r.needed_count, courses: new Set<string>() };
    cat.courses.add(norm(r.course_code));
    categories.set(r.category, cat);
  }
  const unmetRequirements: EligibilityResult["unmetRequirements"] = [];
  const unmetCategories = new Set<string>();
  for (const [category, { needed, courses }] of categories) {
    const have = [...courses].filter((c) => taken.has(c)).length;
    if (have < needed) {
      unmetRequirements.push({ category, needed, have });
      unmetCategories.add(category);
    }
  }

  // 2. Group each course's prereqs: same group_no = OR, different group_no = AND.
  const groupsByCourse = new Map<string, Map<number, string[]>>();
  for (const p of data.prereqs) {
    const course = norm(p.course_code);
    const groups = groupsByCourse.get(course) ?? new Map<number, string[]>();
    const options = groups.get(p.group_no) ?? [];
    options.push(norm(p.option_code));
    groups.set(p.group_no, options);
    groupsByCourse.set(course, groups);
  }

  // 3. For every course not taken yet, check each prereq group.
  const eligibleCourses: EligibilityResult["eligibleCourses"] = [];
  const blockedCourses: EligibilityResult["blockedCourses"] = [];
  for (const course of data.courses) {
    const code = norm(course.code);
    if (taken.has(code)) continue;

    const groups = [...(groupsByCourse.get(code)?.values() ?? [])];
    const missing = groups.filter((options) => !options.some((o) => taken.has(o)));

    if (missing.length > 0) {
      blockedCourses.push({ code, title: course.title, missing });
      continue;
    }
    // Only possible because of a course they're taking right now?
    const needsCurrentCourse = groups.some(
      (options) => !options.some((o) => completed.has(o)) && options.some((o) => current.has(o))
    );
    const countsToward = [...categories.entries()]
      .filter(([cat, { courses }]) => unmetCategories.has(cat) && courses.has(code))
      .map(([cat]) => cat);
    eligibleCourses.push({ code, title: course.title, countsToward, needsCurrentCourse });
  }

  return { eligibleCourses, blockedCourses, unmetRequirements };
}