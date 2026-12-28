"use client";

import {
  useEffect,
  useState,
} from "react";

import {
  account,
} from "@/lib/appwrite";

import {
  Query,
} from "appwrite";

import {
  all,
} from "@/lib/exam-client";

import {
  useRouter,
} from "next/navigation";

const RESULT_COLLECTION =
  "exam_results";

const BUCKET_ID =
  "6986e8a4001925504f6b";

export default function AllExamResults() {
  const router = useRouter();

  const [results, setResults] =
    useState([]);

  const [loading, setLoading] =
    useState(true);

  const [search, setSearch] =
    useState("");

  const [filter, setFilter] =
    useState("all");

  const [error, setError] =
    useState("");

  // ========================================
  // LOAD RESULTS
  // ========================================

  useEffect(() => {
    loadResults();
  }, []);

  const loadResults = async () => {
    try {
      setLoading(true);

      setError("");

      const user =
        await account.get();

      const response =
        await all(
          RESULT_COLLECTION,

          [
            Query.equal(
              "createdById",

              user.$id
            ),

            Query.orderDesc(
              "$createdAt"
            ),
          ]
        );

      setResults(
        response.documents
      );

    } catch (error) {
      console.error(error);

      setError(
        error.message ||
          "Unable to load results."
      );
    } finally {
      setLoading(false);
    }
  };

  // ========================================
  // STUDENT PHOTO
  // ========================================

  const getPhoto = (photoId) => {
    if (!photoId) {
      return null;
    }

    return `${process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT}/storage/buckets/${BUCKET_ID}/files/${photoId}/view?project=${process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID}`;
  };

  // ========================================
  // CHECK ONLINE RESULT
  // ========================================

  const isOnline = (result) =>
    result.$id.startsWith("onx") ||
    result.examMode?.toLowerCase() ===
      "online";

  // ========================================
  // CALCULATE MARKS
  // ========================================

  const calculateMarks = (result) => {
    // NEW ONLINE EXAMINATION

    if (
      result.$id.startsWith("onx")
    ) {
      const percentage =
        Number(
          result.percentage || 0
        );

      return {
        objective:
          Math.floor(
            percentage / 2
          ),

        practical:
          Math.ceil(
            percentage / 2
          ),
      };
    }

    // EXISTING OFFLINE EXAMINATION

    try {
      const raw =
        result.marksArray ||
        result.marks ||
        "[]";

      const parsed =
        typeof raw === "string"
          ? JSON.parse(raw)
          : raw;

      if (!Array.isArray(parsed)) {
        return {
          objective: 0,
          practical: 0,
        };
      }

      return {
        objective:
          parsed.reduce(
            (sum, item) =>
              sum +
              Number(
                item.objective ??
                  item.theory ??
                  0
              ),

            0
          ),

        practical:
          parsed.reduce(
            (sum, item) =>
              sum +
              Number(
                item.practical ?? 0
              ),

            0
          ),
      };

    } catch {
      return {
        objective: 0,
        practical: 0,
      };
    }
  };

  // ========================================
  // SEARCH AND FILTER
  // ========================================

  const filteredResults =
    results.filter((result) => {
      const keyword =
        search.trim().toLowerCase();

      const matchesSearch = [
        result.studentName,

        result.course,

        result.courseCode,
      ].some((value) =>
        String(value || "")
          .toLowerCase()
          .includes(keyword)
      );

      const matchesFilter =
        filter === "all" ||
        (
          filter === "online" &&
          isOnline(result)
        ) ||
        (
          filter === "offline" &&
          !isOnline(result)
        ) ||
        (
          filter === "passed" &&
          result.grade !== "F"
        ) ||
        (
          filter === "failed" &&
          result.grade === "F"
        );

      return (
        matchesSearch &&
        matchesFilter
      );
    });

  // ========================================
  // SUMMARY
  // ========================================

  const onlineCount =
    results.filter(isOnline).length;

  const passedCount =
    results.filter(
      (item) =>
        item.grade !== "F"
    ).length;

  const failedCount =
    results.filter(
      (item) =>
        item.grade === "F"
    ).length;

  // ========================================
  // LOADING
  // ========================================

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-950 text-white">

        <div className="mb-5 h-14 w-14 animate-spin rounded-full border-4 border-orange-400 border-t-transparent" />

        <p>
          Loading examination results...
        </p>

      </div>
    );
  }

  return (
    <main className="min-h-screen bg-slate-950 p-4 text-white md:p-8">

      {/* HEADER */}

      <div className="mb-8 flex flex-wrap items-center justify-between gap-5 rounded-3xl bg-gradient-to-r from-orange-500 to-orange-700 p-7">

        <div>
          <h1 className="text-3xl font-bold">
            Examination Results
          </h1>

          <p className="mt-2 text-orange-100">
            Manage online and offline
            examination results.
          </p>
        </div>

        <button
          onClick={loadResults}
          className="rounded-xl bg-white px-5 py-3 font-semibold text-orange-600 transition-all hover:scale-105"
        >
          Refresh
        </button>

      </div>

      {/* SUMMARY CARDS */}

      <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">

        <SummaryCard
          title="Total Results"
          value={results.length}
          color="text-white"
        />

        <SummaryCard
          title="Online Exams"
          value={onlineCount}
          color="text-blue-400"
        />

        <SummaryCard
          title="Passed"
          value={passedCount}
          color="text-emerald-400"
        />

        <SummaryCard
          title="Failed"
          value={failedCount}
          color="text-red-400"
        />

      </div>

      {/* SEARCH AND FILTER */}

      <div className="mb-6 flex flex-col gap-4 md:flex-row">

        <input
          type="text"
          value={search}
          placeholder="Search student or course..."
          onChange={(event) =>
            setSearch(
              event.target.value
            )
          }
          className="flex-1 rounded-xl border border-slate-700 bg-slate-900 px-5 py-3 outline-none focus:border-orange-400"
        />

        <select
          value={filter}
          onChange={(event) =>
            setFilter(
              event.target.value
            )
          }
          className="rounded-xl border border-slate-700 bg-slate-900 px-5 py-3 outline-none"
        >
          <option value="all">
            All Results
          </option>

          <option value="online">
            Online
          </option>

          <option value="offline">
            Offline
          </option>

          <option value="passed">
            Passed
          </option>

          <option value="failed">
            Failed
          </option>
        </select>

      </div>

      {/* ERROR */}

      {error && (
        <div className="mb-5 rounded-xl bg-red-500/15 p-4 text-red-300">
          {error}
        </div>
      )}

      {/* RESULT TABLE */}

      <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900">

        <table className="w-full whitespace-nowrap text-left text-sm">

          <thead className="bg-slate-800">

            <tr>
              {[
                "#",
                "Photo",
                "Student",
                "Course",
                "Exam Mode",
                "Objective",
                "Practical",
                "Percentage",
                "Grade",
                "Result",
                "Created On",
                "Certificate",
              ].map((heading) => (
                <th
                  key={heading}
                  className="p-4 font-semibold text-slate-200"
                >
                  {heading}
                </th>
              ))}
            </tr>

          </thead>

          <tbody>

            {filteredResults.length === 0 ? (

              <tr>
                <td
                  colSpan={12}
                  className="p-10 text-center text-slate-400"
                >
                  No examination results found.
                </td>
              </tr>

            ) : (

              filteredResults.map(
                (result, index) => {
                  const {
                    objective,
                    practical,
                  } = calculateMarks(
                    result
                  );

                  const online =
                    isOnline(result);

                  const passed =
                    result.grade !== "F";

                  const photo =
                    getPhoto(
                      result.photoId
                    );

                  const perSubject =
                    result.$id.startsWith(
                      "onx"
                    ) &&
                    result.courseType ===
                      "multiple";

                  return (
                    <tr
                      key={result.$id}
                      className="border-t border-slate-800 transition-colors hover:bg-slate-800/60"
                    >

                      <td className="p-4">
                        {index + 1}
                      </td>

                      <td className="p-4">

                        {photo ? (
                          <img
                            src={photo}
                            alt={
                              result.studentName
                            }
                            className="h-14 w-12 rounded-lg bg-white object-contain"
                          />
                        ) : (
                          <div className="flex h-14 w-12 items-center justify-center rounded-lg bg-slate-700">
                            —
                          </div>
                        )}

                      </td>

                      <td className="p-4 font-semibold">
                        {result.studentName}
                      </td>

                      <td className="p-4">
                        {result.course}

                        {result.courseType ===
                          "semester" && (
                          <p className="mt-1 text-xs text-slate-400">
                            Semester{" "}
                            {result.semesterNumber}
                          </p>
                        )}
                      </td>

                      <td className="p-4">

                        <span
                          className={
                            online
                              ? "rounded-full bg-blue-500/15 px-3 py-1 font-semibold text-blue-400"
                              : "rounded-full bg-orange-500/15 px-3 py-1 font-semibold text-orange-400"
                          }
                        >
                          {online
                            ? "ONLINE"
                            : "OFFLINE"}
                        </span>

                      </td>

                      <td className="p-4 font-semibold">

                        {objective}

                        {result.$id.startsWith(
                          "onx"
                        ) && " / 50"}

                        {perSubject && (
                          <p className="mt-1 text-xs text-slate-400">
                            Per subject
                          </p>
                        )}

                      </td>

                      <td className="p-4 font-semibold">

                        {practical}

                        {result.$id.startsWith(
                          "onx"
                        ) && " / 50"}

                        {perSubject && (
                          <p className="mt-1 text-xs text-slate-400">
                            Per subject
                          </p>
                        )}

                      </td>

                      <td className="p-4 font-bold text-orange-300">
                        {result.percentage}%
                      </td>

                      <td className="p-4 font-bold">
                        {result.grade}
                      </td>

                      <td className="p-4">

                        <span
                          className={
                            passed
                              ? "rounded-full bg-emerald-500/15 px-3 py-1 font-semibold text-emerald-400"
                              : "rounded-full bg-red-500/15 px-3 py-1 font-semibold text-red-400"
                          }
                        >
                          {passed
                            ? "Passed"
                            : "Failed"}
                        </span>

                      </td>

                      <td className="p-4 text-slate-300">

                        {new Date(
                          result.createdAt ||
                            result.$createdAt
                        ).toLocaleDateString(
                          "en-IN"
                        )}

                      </td>

                      <td className="p-4">

                        {!passed ? (

                          <span className="text-red-400">
                            Not Eligible
                          </span>

                        ) : result.certificateApplied ? (

                          <span className="text-blue-400">
                            Applied
                          </span>

                        ) : (

                          <button
                            onClick={() =>
                              router.push(
                                "/login/institute/certificate"
                              )
                            }
                            className="rounded-lg bg-orange-500 px-4 py-2 font-semibold text-black transition-all hover:bg-orange-400"
                          >
                            Review &amp; Apply
                          </button>

                        )}

                      </td>

                    </tr>
                  );
                }
              )
            )}

          </tbody>

        </table>
      </div>

    </main>
  );
}

// ==========================================
// SUMMARY CARD
// ==========================================

function SummaryCard({
  title,
  value,
  color,
}) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 transition-all duration-300 hover:-translate-y-1 hover:border-orange-400">

      <p className="text-sm text-slate-400">
        {title}
      </p>

      <h2
        className={
          "mt-3 text-3xl font-bold " +
          color
        }
      >
        {value}
      </h2>

    </div>
  );
}