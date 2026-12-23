"use client";

import { useEffect, useMemo, useState } from "react";
import { databases, account } from "@/lib/appwrite";
import { Query } from "appwrite";
import { useRouter } from "next/navigation";

const DATABASE_ID =
  process.env.NEXT_PUBLIC_APPWRITE_DATABASE_ID;

const ADMISSION_COLLECTION = "student_admissions";

const PAYMENT_COLLECTION = "student_payments";

const LIMIT = 200;

export default function PaymentList() {

  const router = useRouter();

  const [records, setRecords] = useState([]);

  const [searchTerm, setSearchTerm] = useState("");

  const [page, setPage] = useState(0);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");

  const [summary, setSummary] = useState({
    totalFees: 0,
    paidFees: 0,
    balanceFees: 0,
  });

  useEffect(() => {

    let cancelled = false;

    // FETCH ALL DOCUMENTS IN BATCHES OF 200

    const fetchAllDocuments = async (
      collectionId,
      userId
    ) => {

      const allDocuments = [];

      let cursor = null;

      while (!cancelled) {

        const queries = [

          Query.equal("createdById", userId),

          Query.orderAsc("$id"),

          Query.limit(LIMIT),

        ];

        if (cursor) {

          queries.push(
            Query.cursorAfter(cursor)
          );

        }

        const response = await databases.listDocuments(
          DATABASE_ID,
          collectionId,
          queries
        );

        allDocuments.push(...response.documents);

        if (response.documents.length < LIMIT) {

          break;

        }

        cursor =
          response.documents[
            response.documents.length - 1
          ].$id;

      }

      return allDocuments;

    };

    // FETCH ADMISSIONS AND PAYMENTS

    const fetchData = async () => {

      try {

        setLoading(true);

        setError("");

        const user = await account.get();

        if (cancelled) return;

        const [admissions, payments] =
          await Promise.all([

            fetchAllDocuments(
              ADMISSION_COLLECTION,
              user.$id
            ),

            fetchAllDocuments(
              PAYMENT_COLLECTION,
              user.$id
            ),

          ]);

        if (cancelled) return;

        // CREATE PAYMENT MAP

        const paymentMap = new Map();

        payments.forEach((payment) => {

          if (!payment.admissionId) return;

          if (!paymentMap.has(payment.admissionId)) {

            paymentMap.set(
              payment.admissionId,
              []
            );

          }

          paymentMap
            .get(payment.admissionId)
            .push(payment);

        });

        // FORMAT STUDENT RECORDS

        const formatted = admissions.map((adm) => {

          const studentPayments =
            paymentMap.get(adm.$id) || [];

          // SORT PAYMENTS BY CREATION DATE

          studentPayments.sort(
            (a, b) =>
              new Date(b.$createdAt).getTime() -
              new Date(a.$createdAt).getTime()
          );

          // TOTAL PAID FEES

          const paid = studentPayments.reduce(
            (sum, payment) =>
              sum + Number(payment.paymentAmount || 0),
            0
          );

          // LATEST PAYMENT RECEIPT

          const lastPayment = studentPayments[0];

          // TOTAL COURSE FEES

          const total = Number(
            adm.totalFees ?? adm.courseFees ?? 0
          );

          // BALANCE FEES

          const balance = total - paid;

          return {

            ...adm,

            total,

            paid,

            balance,

            paymentId: lastPayment
              ? lastPayment.$id
              : null,

          };

        });

        // SHOW NEWEST ADMISSIONS FIRST

        formatted.sort(
          (a, b) =>
            new Date(b.$createdAt).getTime() -
            new Date(a.$createdAt).getTime()
        );

        // CALCULATE SUMMARY

        const totalFees = formatted.reduce(
          (sum, record) => sum + record.total,
          0
        );

        const paidFees = formatted.reduce(
          (sum, record) => sum + record.paid,
          0
        );

        const balanceFees = formatted.reduce(
          (sum, record) => sum + record.balance,
          0
        );

        setRecords(formatted);

        setSummary({

          totalFees,

          paidFees,

          balanceFees,

        });

      } catch (err) {

        if (cancelled) return;

        console.error("Payment List Error:", err);

        setError(
          err.message || "Unable to load payment records."
        );

      } finally {

        if (!cancelled) {

          setLoading(false);

        }

      }

    };

    fetchData();

    return () => {

      cancelled = true;

    };

  }, []);

  // SEARCH STUDENTS ACROSS ALL RECORDS

  const filteredRecords = useMemo(() => {

    const search = searchTerm
      .trim()
      .toLowerCase();

    if (!search) {

      return records;

    }

    return records.filter((item) => {

      return [

        item.studentName,

        item.rollNumber,

        item.mobile,

        item.courseName,

        item.course,

        item.className,

      ].some((value) =>

        String(value ?? "")
          .toLowerCase()
          .includes(search)

      );

    });

  }, [records, searchTerm]);

  // PAGINATION

  const totalPages = Math.ceil(
    filteredRecords.length / LIMIT
  );

  const paginatedRecords = filteredRecords.slice(
    page * LIMIT,
    (page + 1) * LIMIT
  );

  // HANDLE SEARCH

  const handleSearch = (e) => {

    setSearchTerm(e.target.value);

    setPage(0);

  };

  // CLEAR SEARCH

  const clearSearch = () => {

    setSearchTerm("");

    setPage(0);

  };

  // INDIAN CURRENCY FORMAT

  const formatMoney = (amount) => {

    return Number(amount || 0).toLocaleString(
      "en-IN",
      {
        maximumFractionDigits: 2,
      }
    );

  };

  return (

    <div className="p-4 md:p-10">

      {/* HEADER */}

      <div className="flex flex-col md:flex-row justify-between md:items-center gap-4 mb-6">

        <h2 className="text-2xl font-bold text-gray-800">

          List Students Payments

        </h2>

        <div className="flex flex-wrap gap-4">

          <button
            onClick={() =>
              router.push(
                "/login/institute/manage-student/fees/add"
              )
            }
            className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 transition-all"
          >

            + Add New Payment

          </button>

          <button
            className="bg-red-500 text-white px-4 py-2 rounded-md hover:bg-red-600 transition-all"
          >

            Export

          </button>

        </div>

      </div>

      {/* FEES SUMMARY */}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-6">

        {/* TOTAL FEES */}

        <div className="bg-blue-50 border border-blue-200 rounded-xl p-5 shadow-sm">

          <p className="text-sm font-semibold text-blue-600">

            Total Fees

          </p>

          <h3 className="text-2xl font-bold text-blue-800 mt-2">

            ₹ {formatMoney(summary.totalFees)}

          </h3>

        </div>

        {/* PAID FEES */}

        <div className="bg-green-50 border border-green-200 rounded-xl p-5 shadow-sm">

          <p className="text-sm font-semibold text-green-600">

            Paid Fees

          </p>

          <h3 className="text-2xl font-bold text-green-800 mt-2">

            ₹ {formatMoney(summary.paidFees)}

          </h3>

        </div>

        {/* BALANCE FEES */}

        <div className="bg-red-50 border border-red-200 rounded-xl p-5 shadow-sm">

          <p className="text-sm font-semibold text-red-600">

            Balance Fees

          </p>

          <h3 className="text-2xl font-bold text-red-800 mt-2">

            ₹ {formatMoney(summary.balanceFees)}

          </h3>

        </div>

      </div>

      {/* SEARCH SECTION */}

      <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-4 mb-6">

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">

          <div className="relative w-full md:max-w-lg">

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

            {/* SEARCH INPUT */}

            <input
              type="text"
              value={searchTerm}
              onChange={handleSearch}
              placeholder="Search name, roll number, mobile or course..."
              aria-label="Search students"
              autoComplete="off"
              className="w-full border border-gray-300 rounded-lg pl-12 pr-12 py-3 text-sm text-gray-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all"
            />

            {/* CLEAR BUTTON */}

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
                ? `Search Results: ${filteredRecords.length}`
                : `Total Students: ${records.length}`}

          </div>

        </div>

      </div>

      {/* PAYMENT TABLE */}

      <div className="overflow-x-auto rounded-lg border border-gray-300">

        <table className="w-full border-collapse">

          <thead className="bg-yellow-200">

            <tr>

              <th className="p-3 border">
                #
              </th>

              <th className="p-3 border">
                Student Name
              </th>

              <th className="p-3 border">
                Course Name
              </th>

              <th className="p-3 border text-center">
                Total Fees
              </th>

              <th className="p-3 border text-center">
                Fees Paid
              </th>

              <th className="p-3 border text-center">
                Balance
              </th>

              <th className="p-3 border text-center">
                Action
              </th>

            </tr>

          </thead>

          <tbody>

            {loading ? (

              <tr>

                <td
                  colSpan={7}
                  className="text-center p-12"
                >

                  <div className="flex flex-col items-center justify-center gap-3">

                    <div className="w-9 h-9 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin" />

                    <p className="text-gray-500 font-medium">

                      Loading payment records...

                    </p>

                  </div>

                </td>

              </tr>

            ) : error ? (

              <tr>

                <td
                  colSpan={7}
                  className="text-center p-8 text-red-600"
                >

                  {error}

                </td>

              </tr>

            ) : paginatedRecords.length === 0 ? (

              <tr>

                <td
                  colSpan={7}
                  className="text-center p-10 text-gray-500"
                >

                  {searchTerm.trim() ? (

                    <div>

                      <p className="text-lg font-semibold">

                        No Student Found

                      </p>

                      <p className="text-sm mt-2">

                        No results for "{searchTerm}"

                      </p>

                      <button
                        onClick={clearSearch}
                        className="mt-4 bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700"
                      >

                        Clear Search

                      </button>

                    </div>

                  ) : (

                    "No Data Available"

                  )}

                </td>

              </tr>

            ) : (

              paginatedRecords.map((item, index) => (

                <tr
                  key={item.$id}
                  className="hover:bg-blue-50 transition-colors"
                >

                  {/* SERIAL NUMBER */}

                  <td className="p-3 border text-center">

                    {page * LIMIT + index + 1}

                  </td>

                  {/* STUDENT NAME */}

                  <td className="p-3 border">

                    <div className="font-semibold text-gray-800">

                      {item.studentName || "-"}

                    </div>

                    {item.rollNumber && (

                      <div className="text-xs text-indigo-600 mt-1">

                        Roll No: {item.rollNumber}

                      </div>

                    )}

                  </td>

                  {/* COURSE NAME */}

                  <td className="p-3 border">

                    {item.courseName ||
                      item.course ||
                      "-"}

                  </td>

                  {/* TOTAL FEES */}

                  <td className="p-3 border text-center font-medium whitespace-nowrap">

                    ₹ {formatMoney(item.total)}

                  </td>

                  {/* PAID FEES */}

                  <td className="p-3 border text-green-600 text-center font-semibold whitespace-nowrap">

                    ₹ {formatMoney(item.paid)}

                  </td>

                  {/* BALANCE FEES */}

                  <td className="p-3 border text-center font-semibold whitespace-nowrap">

                    <span
                      className={
                        item.balance > 0
                          ? "text-red-600"
                          : "text-green-600"
                      }
                    >

                      ₹ {formatMoney(item.balance)}

                    </span>

                  </td>

                  {/* VIEW RECEIPT */}

                  <td className="p-3 border text-center">

                    {item.paymentId ? (

                      <button
                        onClick={() =>
                          router.push(
                            `/login/institute/manage-student/fees/receipt/${item.paymentId}`
                          )
                        }
                        className="bg-blue-500 text-white px-4 py-1.5 rounded-md hover:bg-blue-600 transition-all whitespace-nowrap"
                      >

                        View Receipt

                      </button>

                    ) : (

                      <span className="text-gray-400 text-sm whitespace-nowrap">

                        No Receipt

                      </span>

                    )}

                  </td>

                </tr>

              ))

            )}

          </tbody>

        </table>

      </div>

      {/* PAGINATION */}

      {!loading &&
        !error &&
        filteredRecords.length > 0 && (

          <div className="flex flex-col md:flex-row items-center justify-between gap-4 mt-6">

            {/* RECORD COUNT */}

            <div className="text-sm text-gray-600">

              Showing{" "}

              <span className="font-semibold">

                {page * LIMIT + 1}

              </span>

              {" "}to{" "}

              <span className="font-semibold">

                {Math.min(
                  (page + 1) * LIMIT,
                  filteredRecords.length
                )}

              </span>

              {" "}of{" "}

              <span className="font-semibold">

                {filteredRecords.length}

              </span>

              {" "}students

            </div>

            {/* PAGE BUTTONS */}

            {totalPages > 1 && (

              <div className="flex items-center gap-4">

                <button
                  disabled={page === 0}
                  onClick={() => {

                    setPage((prev) => prev - 1);

                    window.scrollTo({
                      top: 0,
                      behavior: "smooth",
                    });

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

                    setPage((prev) => prev + 1);

                    window.scrollTo({
                      top: 0,
                      behavior: "smooth",
                    });

                  }}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                >

                  Next →

                </button>

              </div>

            )}

          </div>

        )}

    </div>

  );

}