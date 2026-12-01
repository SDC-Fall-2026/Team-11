
"use client";

import { useEffect, useState } from "react";

type Course = {
  code: string;
  title: string;
  credits: string | null;
  termsOffered: string | null;
  countsTowards: string[];
  sourceUrl: string | null;
  missingPrerequisites: {
    options: {
      code: string;
      title: string;
    }[];
  }[];
  studentTips: {
    text: string;
    authorYear: string | null;
  }[];
  afterCurrent?: boolean;
};

type Pick = {
  code: string;
  title: string;
  reason: string;
};

type RecommendationData = {
  picks: Pick[];
  recommended: Course[];
  otherCourses: Course[];
  message?: string;
  disclaimer: string;
};

function CourseCard({
  course,
  future = false,
}: {
  course: Course;
  future?: boolean;
}) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-gray-900">
            {course.code}: {course.title}
          </h3>

          <p className="mt-1 text-sm text-gray-600">
            {course.credits ? `${course.credits} credits` : ""}
            {course.termsOffered ? ` · Offered: ${course.termsOffered}` : ""}
          </p>
          {course.afterCurrent && (
            <p className="mt-1 text-xs text-gray-500">
              After you finish your current courses
            </p>
          )}
        </div>

        <span
          className={`rounded-full px-3 py-1 text-xs font-semibold ${
            future
              ? "bg-amber-100 text-amber-800"
              : "bg-green-100 text-green-800"
          }`}
        >
          {future ? "Prerequisites needed" : "Ready to consider"}
        </span>
      </div>

      {course.countsTowards.length > 0 && (
        <div className="mt-4">
          <p className="text-sm font-semibold text-gray-700">
            Counts toward:
          </p>
          <div className="mt-1 flex flex-wrap gap-2">
            {course.countsTowards.map((category) => (
              <span
                key={category}
                className="rounded-md bg-gray-100 px-2 py-1 text-xs text-gray-700"
              >
                {category}
              </span>
            ))}
          </div>
        </div>
      )}

      {future && course.missingPrerequisites.length > 0 && (
        <div className="mt-4 rounded-lg bg-amber-50 p-4">
          <p className="font-semibold text-amber-900">
            Prerequisites to complete first:
          </p>

          <ul className="mt-2 space-y-2 text-sm text-amber-900">
            {course.missingPrerequisites.map((group, index) => (
              <li key={index}>
                <span className="font-medium">Complete one of:</span>{" "}
                {group.options
                  .map((option) => `${option.code} (${option.title})`)
                  .join(" OR ")}
              </li>
            ))}
          </ul>

          <p className="mt-2 text-xs text-amber-800">
            Each listed group must be satisfied. Check the official course
            catalog to confirm prerequisite details.
          </p>
        </div>
      )}

      <div className="mt-4">
        <p className="text-sm font-semibold text-gray-700">
          Student tips
        </p>

        {course.studentTips.length > 0 ? (
          <ul className="mt-2 space-y-2">
            {course.studentTips.map((tip, index) => (
              <li
                key={index}
                className="rounded-lg bg-gray-50 p-3 text-sm text-gray-700"
              >
                {tip.text}
                {tip.authorYear && (
                  <p className="mt-1 text-xs text-gray-500">
                    Student year: {tip.authorYear}
                  </p>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-sm text-gray-500">
            No approved student tips are available for this course yet.
          </p>
        )}
      </div>

      {course.sourceUrl && (
        <a
          href={course.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 inline-block text-sm font-medium text-blue-700 hover:underline"
        >
          View course information
        </a>
      )}
    </div>
  );
}

export default function RecommendClient() {
  const [data, setData] = useState<RecommendationData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadRecommendations() {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/recommend", {        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Could not load recommendations.");
      }

      setData(result);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadRecommendations();
  }, []);

  if (loading) {
    return (
      <div className="py-16 text-center text-gray-600">
        Finding courses for your major...
      </div>
    );
  }

  if (error) {
    return (
      <div className="py-10">
        <p className="text-red-600">{error}</p>
        <button
          onClick={loadRecommendations}
          className="mt-4 rounded-lg bg-blue-700 px-4 py-2 text-white hover:bg-blue-800"
        >
          Try again
        </button>
      </div>
    );
  }

  if (!data) return null;

  return (
    <div className="space-y-10">
      {data.picks.length > 0 && (
        <section>
          <h2 className="text-2xl font-bold text-gray-900">Top picks for you</h2>
          <p className="mt-1 text-sm text-gray-600">
            Picked by AI from the courses you can take. Double-check with your advisor.
          </p>
          <ol className="mt-5 space-y-3">
            {data.picks.map((pick, index) => (
              <li key={pick.code} className="rounded-xl border border-red-200 bg-red-50 p-5">
                <h3 className="text-lg font-bold text-gray-900">
                  {index + 1}. {pick.code}: {pick.title}
                </h3>
                <p className="mt-2 text-sm text-gray-700">{pick.reason}</p>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section>
        <h2 className="text-2xl font-bold text-gray-900">
          Recommended Courses
        </h2>
        <p className="mt-1 text-sm text-gray-600">
        Every course you meet the prerequisites for, based on your profile.
        </p>

        {data.recommended.length > 0 ? (
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            {data.recommended.map((course) => (
              <CourseCard key={course.code} course={course} />
            ))}
          </div>
        ) : (
          <p className="mt-4 rounded-lg bg-gray-50 p-4 text-sm text-gray-600">
            No courses are currently listed as ready to consider. Look below
            for courses you may be able to take after completing prerequisites.
          </p>
        )}
      </section>

      <section>
        <h2 className="text-2xl font-bold text-gray-900">
          Other Courses to Consider
        </h2>
        <p className="mt-1 text-sm text-gray-600">
          These courses also appear in your major's requirements, but PeerConnect
          shows prerequisites that you have not yet completed.
        </p>

        {data.otherCourses.length > 0 ? (
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            {data.otherCourses.map((course) => (
              <CourseCard
                key={course.code}
                course={course}
                future
              />
            ))}
          </div>
        ) : (
          <p className="mt-4 rounded-lg bg-gray-50 p-4 text-sm text-gray-600">
            No additional courses with outstanding prerequisites were found
            in the current database.
          </p>
        )}
      </section>

      {data.message && (
        <p className="rounded-lg bg-gray-50 p-4 text-sm text-gray-600">
          {data.message}
        </p>
      )}

      <p className="border-t border-gray-200 pt-4 text-sm text-gray-500">
        {data.disclaimer}
      </p>
    </div>
  );
}
