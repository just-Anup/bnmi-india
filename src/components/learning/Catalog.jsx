"use client";

import {
  useEffect,
  useState,
} from "react";

import Link from "next/link";

import {
  api,
  money,
} from "@/lib/learning-client";

export default function Catalog({
  mine = false,
}) {
  const [data, setData] = useState(null);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [error, setError] = useState("");

  // ========================================
  // FETCH COURSES
  // ========================================

  useEffect(() => {
    api("?action=catalog")
      .then(setData)
      .catch((e) => {
        setError(e.message);
      });
  }, []);

  // ========================================
  // FILTER COURSES
  // ========================================

  const courses = (
    data?.courses || []
  ).filter(
    (c) =>
      !mine ||
      c.owned ||
      c.admitted
  );

  const categories = [
    "All",

    ...new Set(
      courses.map((c) => c.category)
    ),
  ];

  const visible = courses.filter((c) => {
    const matchesCategory =
      category === "All" ||
      c.category === category;

    const searchableText =
      `${c.title} ${c.description} ${c.instructor} ${c.category}`;

    const matchesSearch =
      searchableText
        .toLowerCase()
        .includes(search.toLowerCase());

    return (
      matchesCategory &&
      matchesSearch
    );
  });

  // ========================================
  // PAGE DESIGN
  // ========================================

  return (
    <main className="space-y-5 text-slate-900">

      {/* HEADER */}

      <section className="rounded-2xl bg-gradient-to-r from-[#2d2a1f] to-[#51472d] p-6 text-white">
        <p className="text-sm text-amber-200">
          BNMI Learning
        </p>

        <h1 className="mt-2 text-3xl font-bold">
          {mine
            ? "My Courses"
            : "Explore Courses"}
        </h1>

        <p className="mt-2 text-sm text-gray-200">
          {mine
            ? "Your admission-related courses and purchased learning library."
            : "Find your next skill. Watch free introductions before you purchase."}
        </p>

        {/* SEARCH BAR */}

        <input
          type="search"
          placeholder="Search courses, skills or instructors..."
          className="mt-5 w-full max-w-xl rounded-xl bg-white p-3 text-slate-900"
          value={search}
          onChange={(e) =>
            setSearch(e.target.value)
          }
        />
      </section>

      {/* LEARNING LOGIN MESSAGE */}

      {data && !data.signedIn && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm">
          Sign in to your linked BNMI Learning
          account for personal courses and
          purchases.{" "}

          <Link
            className="font-bold underline"
            href="/student/learning-login"
          >
            Learning sign-in →
          </Link>
        </div>
      )}

      {/* ERRORS */}

      {error && (
        <p
          role="alert"
          className="text-red-700"
        >
          {error}
        </p>
      )}

      {/* LOADING */}

      {!data && !error && (
        <p>Loading courses...</p>
      )}

      {/* CATEGORY FILTER */}

      <div className="flex flex-wrap gap-2">
        {categories.map((c) => (
          <button
            key={c}
            onClick={() => setCategory(c)}
            className={`
              rounded-full border px-4 py-2 text-sm
              ${
                category === c
                  ? "bg-[#51472d] text-white"
                  : "bg-white"
              }
            `}
          >
            {c}
          </button>
        ))}
      </div>

      {/* EMPTY STATE */}

      {data && visible.length === 0 && (
        <div className="rounded-xl bg-white p-6 text-slate-600">
          {mine
            ? "No matching courses yet. Explore courses or ask BNMI to link your admission."
            : "No courses match your search."}
        </div>
      )}

      {/* COURSE CARDS */}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {visible.map((c) => (
          <Link
            key={c.id}
            href={`/student/explore-courses/${c.id}`}
            className="overflow-hidden rounded-xl border bg-white shadow-sm hover:shadow-md"
          >

            {/* COURSE THUMBNAIL */}

            <div className="aspect-video bg-slate-200">
              {c.thumbnail ? (
                <img
                  src={c.thumbnail}
                  alt=""
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full items-center justify-center text-lg font-bold text-slate-500">
                  BNMI Learning
                </div>
              )}
            </div>

            {/* COURSE DETAILS */}

            <div className="space-y-2 p-4">
              <p className="text-xs font-bold text-indigo-700">
                {c.category}
              </p>

              <h2 className="text-lg font-bold">
                {c.title}
              </h2>

              <p className="text-sm text-slate-500">
                {c.instructor}
              </p>

              <p className="line-clamp-2 text-sm">
                {c.description}
              </p>

              <div className="flex flex-wrap items-center gap-2">
                <b>
                  {c.owned
                    ? "Purchased"
                    : c.pricePaise
                    ? money(c.pricePaise)
                    : "Free"}
                </b>

                {c.admitted && (
                  <span className="rounded bg-amber-100 px-2 py-1 text-xs">
                    Your admission course
                  </span>
                )}
              </div>
            </div>
          </Link>
        ))}
      </div>
    </main>
  );
}