"use client";

import { enrollmentNumber } from "@/lib/enrollment.mjs";

import { useEffect, useState } from "react";
import { databases, account } from "@/lib/appwrite";
import { Query } from "appwrite";
import { useRouter } from "next/navigation";

const DATABASE_ID =
  process.env.NEXT_PUBLIC_APPWRITE_DATABASE_ID;

const COLLECTION_ID = "student_admissions";

const BUCKET_ID = "6986e8a4001925504f6b";

const LIMIT = 10;

export default function AdmissionList() {

  const router = useRouter();

  const [students, setStudents] = useState([]);

  const [page, setPage] = useState(0);

  const [total, setTotal] = useState(0);

  const [searchTerm, setSearchTerm] = useState("");

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");

  const totalPages = Math.ceil(total / LIMIT);

  useEffect(() => {

    let cancelled = false;

    const fetchStudents = async () => {

      try {

        setLoading(true);

        setError("");

        const user = await account.get();

        if (cancelled) return;

        const queries = [

          Query.equal("createdById", user.$id),

          Query.orderDesc("createdAt"),

          Query.limit(LIMIT),

          Query.offset(page * LIMIT),

        ];

        // Search across all admission records
        if (searchTerm.trim()) {

          queries.push(
            Query.contains(
              "studentName",
              searchTerm.trim()
            )
          );

        }

        const res = await databases.listDocuments(
          DATABASE_ID,
          COLLECTION_ID,
          queries
        );

        if (cancelled) return;

        setStudents(res.documents);

        setTotal(res.total);

      } catch (err) {

        if (cancelled) return;

        console.error("Error fetching students:", err);

        setStudents([]);

        setTotal(0);

        setError(
          err.message || "Unable to load students."
        );

      } finally {

        if (!cancelled) {
          setLoading(false);
        }

      }

    };

    // Wait briefly while typing to avoid unnecessary requests
    const timer = setTimeout(
      fetchStudents,
      searchTerm.trim() ? 350 : 0
    );

    return () => {

      cancelled = true;

      clearTimeout(timer);

    };

  }, [page, searchTerm]);

  const handleSearch = (e) => {

    setSearchTerm(e.target.value);

    setPage(0);

    setLoading(true);

    setError("");

  };

  const clearSearch = () => {

    setSearchTerm("");

    setPage(0);

    setLoading(true);

    setError("");

  };

  return (

    <div className="p-4 md:p-10">

      {/* PAGE HEADER */}

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">

        <h1 className="text-2xl font-bold text-gray-800">
          LIST STUDENT ADMISSION
        </h1>

        <button
          onClick={() =>
            router.push(
              "/login/institute/manage-student/admission/add"
            )
          }
          className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-lg font-semibold transition-all"
        >
          + ADD NEW STUDENT
        </button>

      </div>

      {/* SEARCH SECTION */}

      <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-4 mb-6">

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">

          <div className="relative w-full md:max-w-md">

            {/* SEARCH ICON */}

            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
              aria-hidden="true"
            >
              <circle
                cx="11"
                cy="11"
                r="7"
              />

              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M16 16L21 21"
              />

            </svg>

            <input
              type="text"
              value={searchTerm}
              onChange={handleSearch}
              placeholder="Search by student name..."
              aria-label="Search by student name"
              autoComplete="off"
              className="w-full border border-gray-300 rounded-lg pl-12 pr-12 py-3 text-sm text-gray-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all"
            />

            {/* CLEAR SEARCH */}

            {searchTerm && (

              <button
                type="button"
                onClick={clearSearch}
                aria-label="Clear search"
                className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-red-500 text-xl font-bold"
              >
                ×
              </button>

            )}

          </div>

          {/* STUDENT COUNT */}

          <div className="bg-blue-50 text-blue-700 px-4 py-2 rounded-lg font-semibold text-sm">

            {loading
              ? "Loading..."
              : searchTerm.trim()
                ? `Search Results: ${total}`
                : `Total Students: ${total}`}

          </div>

        </div>

      </div>

      {/* ADMISSION TABLE */}

      <div className="overflow-x-auto rounded-lg border border-gray-200">

        <table className="w-full border-collapse">

          <thead className="bg-yellow-200">

            <tr>

              <th className="border p-2">
                S/N
              </th>

              <th className="border p-2">
                Status
              </th>

              <th className="border p-2">
                Photo
              </th>

              <th className="border p-2">
                Batch
              </th>

              <th className="border p-2">
                Student Name
              </th>

              <th className="border p-2">
                Course
              </th>

              <th className="border p-2">
                Mobile
              </th>

              <th className="border p-2">
                Username
              </th>

              <th className="border p-2">
                Password
              </th>

              <th className="border p-2">
                Action
              </th>

            </tr>

          </thead>

          <tbody>

            {loading ? (

              <tr>

                <td
                  colSpan={10}
                  className="text-center p-10"
                >

                  <div className="flex flex-col items-center justify-center gap-3">

                    <div className="w-8 h-8 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin" />

                    <span className="text-gray-500">
                      Loading students...
                    </span>

                  </div>

                </td>

              </tr>

            ) : error ? (

              <tr>

                <td
                  colSpan={10}
                  className="text-center p-8 text-red-600"
                >
                  {error}
                </td>

              </tr>

            ) : students.length === 0 ? (

              <tr>

                <td
                  colSpan={10}
                  className="text-center p-10 text-gray-500"
                >

                  {searchTerm.trim() ? (

                    <div>

                      <p className="font-semibold text-lg">
                        No Student Found
                      </p>

                      <p className="text-sm mt-2">
                        No results for "{searchTerm}"
                      </p>

                      <button
                        onClick={clearSearch}
                        className="mt-4 bg-blue-600 text-white px-4 py-2 rounded-lg"
                      >
                        Clear Search
                      </button>

                    </div>

                  ) : (

                    "No Data Found"

                  )}

                </td>

              </tr>

            ) : (

              students.map((item, index) => (

                <tr
                  key={item.$id}
                  className="hover:bg-blue-50 transition-colors"
                >

                  {/* SERIAL NUMBER */}

                  <td className="border p-2 text-center">

                    {page * LIMIT + index + 1}

                  </td>

                  {/* STATUS */}

                  <td className="border p-2">

                    {item.status}

                  </td>

                  {/* STUDENT PHOTO */}

                  <td className="border p-2">

                    {item.photoId ? (

                      <img
                        src={`${process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT}/storage/buckets/${BUCKET_ID}/files/${item.photoId}/view?project=${process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID}`}
                        loading="lazy"
                        decoding="async"
                        width={50}
                        height={50}
                        className="w-[50px] h-[50px] rounded object-contain bg-white mx-auto"
                        alt={item.studentName}
                      />

                    ) : (

                      "No Photo"

                    )}

                  </td>

                  {/* BATCH */}

                  <td className="border p-2">

                    {item.batch}

                  </td>

                  {/* STUDENT NAME */}

                  <td className="border p-2">

                    <div className="font-semibold">

                      {item.studentName}

                    </div>

                    <div className="text-xs text-indigo-700 break-all mt-1">

                      Enrollment No.{" "}
                      {enrollmentNumber(item.$id)}

                    </div>

                  </td>

                  {/* COURSE */}

                  <td className="border p-2">

                    {item.courseName}

                  </td>

                  {/* MOBILE */}

                  <td className="border p-2">

                    {item.mobile}

                  </td>

                  {/* USERNAME */}

                  <td className="border p-2">

                    {item.username || "-"}

                  </td>

                  {/* PASSWORD */}

                  <td className="border p-2">

                    {item.password || "-"}

                  </td>

                  {/* ACTION BUTTONS */}

                  <td className="border p-2">

                    <div className="flex flex-wrap gap-2">

                      <button
                        onClick={() =>
                          router.push(
                            `/login/institute/manage-student/admission/edit/${item.$id}`
                          )
                        }
                        className="bg-blue-500 hover:bg-blue-600 text-white px-3 py-1.5 rounded text-sm transition-all"
                      >
                        Edit
                      </button>

                      <button
                        onClick={() =>
                          router.push(
                            `/login/institute/manage-student/admission/form/${item.$id}`
                          )
                        }
                        className="bg-yellow-500 hover:bg-yellow-600 text-white px-3 py-1.5 rounded text-sm whitespace-nowrap transition-all"
                      >
                        Admission Form
                      </button>

                      <button
                        onClick={() =>
                          router.push(
                            `/login/institute/manage-student/admission/idcard/${item.$id}`
                          )
                        }
                        className="bg-green-600 hover:bg-green-700 text-white px-3 py-1.5 rounded text-sm whitespace-nowrap transition-all"
                      >
                        ID Card
                      </button>

                    </div>

                  </td>

                </tr>

              ))

            )}

          </tbody>

        </table>

      </div>

      {/* PAGINATION */}

      {!loading && !error && total > 0 && (

        <div className="flex flex-col md:flex-row items-center justify-between gap-4 mt-6">

          <div className="text-sm text-gray-600">

            Showing{" "}

            <span className="font-semibold">

              {page * LIMIT + 1}

            </span>

            {" "}to{" "}

            <span className="font-semibold">

              {Math.min((page + 1) * LIMIT, total)}

            </span>

            {" "}of{" "}

            <span className="font-semibold">

              {total}

            </span>

            {" "}students

          </div>

          <div className="flex items-center gap-4">

            <button
              disabled={page === 0}
              onClick={() => {
                setLoading(true);
                setPage((prev) => prev - 1);
              }}
              className="px-4 py-2 bg-gray-200 hover:bg-gray-300 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed transition-all"
            >
              ← Previous
            </button>

            <span className="font-semibold text-gray-700">

              Page {page + 1} of {totalPages}

            </span>

            <button
              disabled={page + 1 >= totalPages}
              onClick={() => {
                setLoading(true);
                setPage((prev) => prev + 1);
              }}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg disabled:opacity-50 disabled:cursor-not-allowed transition-all"
            >
              Next →
            </button>

          </div>

        </div>

      )}

    </div>

  );

}