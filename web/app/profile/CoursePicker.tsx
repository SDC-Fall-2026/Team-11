"use client";
import { useState } from "react";

export type Course = { code: string; title: string };

// "cs300" and "CS 300" should match each other
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

export default function CoursePicker({
  label,
  courses,
  selected,
  onChange,
  hidden = [],
}: {
  label: string;
  courses: Course[];
  selected: string[];
  onChange: (codes: string[]) => void;
  hidden?: string[];
}) {
  const [query, setQuery] = useState("");
  const q = norm(query);

  const results = q
    ? courses
        .filter(
          (c) =>
            !selected.includes(c.code) &&
            !hidden.includes(c.code) &&
            (norm(c.code).includes(q) || norm(c.title).includes(q))
        )
        .slice(0, 6)
    : [];

  const titleOf = (code: string) => courses.find((c) => c.code === code)?.title ?? code;

  return (
    <div>
      <label className="block text-sm font-medium">{label}</label>
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search, e.g. CS 300 or Programming"
        className="mt-1 w-full rounded-lg border px-3 py-3 text-base"
      />

      {results.length > 0 && (
        <ul className="mt-1 divide-y rounded-lg border bg-white shadow-sm">
          {results.map((c) => (
            <li key={c.code}>
              <button
                type="button"
                onClick={() => {
                  onChange([...selected, c.code]);
                  setQuery("");
                }}
                className="w-full px-3 py-3 text-left text-sm active:bg-gray-100"
              >
                <span className="font-semibold">{c.code}</span> — {c.title}
              </button>
            </li>
          ))}
        </ul>
      )}
      {q && results.length === 0 && (
        <p className="mt-1 text-sm text-gray-500">No matching courses.</p>
      )}

      <div className="mt-2 flex flex-wrap gap-2">
        {selected.map((code) => (
          <span
            key={code}
            title={titleOf(code)}
            className="inline-flex items-center gap-2 rounded-full bg-red-50 px-3 py-1 text-sm text-red-800"
          >
            {code}
            <button
              type="button"
              aria-label={`Remove ${code}`}
              onClick={() => onChange(selected.filter((c) => c !== code))}
              className="text-base leading-none"
            >
              ×
            </button>
          </span>
        ))}
      </div>
    </div>
  );
}