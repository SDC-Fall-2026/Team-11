
import { NextResponse } from "next/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { createClient } from "../../../lib/supabase/server";

export async function POST() {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Please sign in to see your recommendations." },
        { status: 401 }
      );
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !serviceRoleKey) {
      return NextResponse.json(
        { error: "Supabase environment variables are missing." },
        { status: 500 }
      );
    }

    const admin = createAdminClient(supabaseUrl, serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    // Get the student's profile.
    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .select("major, year, completed_courses, current_courses")
      .eq("id", user.id)
      .single();

    if (profileError || !profile) {
      return NextResponse.json(
        { error: "Could not find your profile." },
        { status: 404 }
      );
    }

    if (!profile.major) {
      return NextResponse.json(
        { error: "Please add your major to your profile first." },
        { status: 400 }
      );
    }

    const completed = new Set(profile.completed_courses || []);
    const current = new Set(profile.current_courses || []);

    // Get the courses that count toward the student's major.
    const { data: requirements, error: requirementsError } = await admin
      .from("requirements")
      .select("category, course_code")
      .eq("major", profile.major);

    if (requirementsError) throw requirementsError;

    if (!requirements || requirements.length === 0) {
      return NextResponse.json({
        recommended: [],
        otherCourses: [],
        message:
          "No course requirements were found for your major. Check that your major matches the requirements data.",
        disclaimer:
          "These are suggestions, not official advice. Requirements change, so check your plan with an academic advisor before enrolling.",
      });
    }

    const courseCodes = [
      ...new Set(requirements.map((item) => item.course_code)),
    ];

    // Get course information from the database.
    const { data: courses, error: coursesError } = await admin
      .from("courses")
      .select("code, title, credits, terms_offered, source_url")
      .in("code", courseCodes);

    if (coursesError) throw coursesError;

    // Get prerequisite information for these courses.
    const { data: prerequisites, error: prerequisitesError } = await admin
      .from("prereqs")
      .select("course_code, group_no, option_code")
      .in("course_code", courseCodes);

    if (prerequisitesError) throw prerequisitesError;

    // Get only approved student tips.
    const { data: answers, error: answersError } = await admin
      .from("answers")
      .select("course_code, body, author_year")
      .eq("approved", true)
      .in("course_code", courseCodes);

    if (answersError) throw answersError;

    const courseMap = new Map(
      (courses || []).map((course) => [course.code, course])
    );

    const answerMap = new Map<string, any[]>();

    for (const answer of answers || []) {
      const existing = answerMap.get(answer.course_code) || [];
      existing.push(answer);
      answerMap.set(answer.course_code, existing);
    }

    const recommended: any[] = [];
    const otherCourses: any[] = [];

    for (const code of courseCodes) {
      // Don't recommend courses already completed or in progress.
      if (completed.has(code) || current.has(code)) continue;

      const course = courseMap.get(code);

      // Skip courses without matching course information.
      if (!course) continue;

      const courseRequirements = requirements
        .filter((item) => item.course_code === code)
        .map((item) => item.category);

      const coursePrerequisites = (prerequisites || []).filter(
        (item) => item.course_code === code
      );

      // Each group is required, but one option within a group is enough.
      const groups = new Map<number, string[]>();

      for (const prerequisite of coursePrerequisites) {
        const options = groups.get(prerequisite.group_no) || [];
        options.push(prerequisite.option_code);
        groups.set(prerequisite.group_no, options);
      }

      const missingPrerequisites: {
        options: { code: string; title: string }[];
      }[] = [];

      for (const options of groups.values()) {
        const groupSatisfied = options.some((option) =>
          completed.has(option)
        );

        if (!groupSatisfied) {
          missingPrerequisites.push({
            options: options.map((option) => ({
              code: option,
              title: courseMap.get(option)?.title || option,
            })),
          });
        }
      }

      const suggestion = {
        code: course.code,
        title: course.title,
        credits: course.credits,
        termsOffered: course.terms_offered,
        countsTowards: [...new Set(courseRequirements)],
        sourceUrl: course.source_url,
        missingPrerequisites,
        studentTips: (answerMap.get(code) || []).map((answer) => ({
          text: answer.body,
          authorYear: answer.author_year,
        })),
      };

      if (missingPrerequisites.length === 0) {
        recommended.push(suggestion);
      } else {
        otherCourses.push(suggestion);
      }
    }

    recommended.sort((a, b) => a.code.localeCompare(b.code));
    otherCourses.sort((a, b) => a.code.localeCompare(b.code));

    return NextResponse.json({
      recommended,
      otherCourses,
      message:
        recommended.length === 0 && otherCourses.length === 0
          ? "No matching courses were found in your major's current requirements data."
          : "",
      disclaimer:
        "These are suggestions, not official advice. Requirements change, so check your plan with an academic advisor before enrolling.",
    });
  } catch (error) {
    console.error("Recommendation error:", error);

    return NextResponse.json(
      { error: "Something went wrong while generating recommendations." },
      { status: 500 }
    );
  }
}
