"use client";

export const dynamic = "force-dynamic";

import {
  useState,
  useEffect,
  useCallback
} from "react";

import {
  databases
} from "@/lib/appwrite";

import {
  Query
} from "appwrite";

const DATABASE_ID =
  process.env.NEXT_PUBLIC_APPWRITE_DATABASE_ID;

const ENDPOINT =
  process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT;

const PROJECT_ID =
  process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID;

const BUCKET_ID =
  "6986e8a4001925504f6b";

export default function VerifyHome() {

  const [activeTab, setActiveTab] =
    useState("student");

  const [atc, setAtc] =
    useState("");

  const [enrollment, setEnrollment] =
    useState("");

  const [error, setError] =
    useState("");

  const [franchise, setFranchise] =
    useState(null);

  const [student, setStudent] =
    useState(null);

  const [loading, setLoading] =
    useState(false);

  const [franchiseData, setFranchiseData] =
    useState(null);

  const [showModal, setShowModal] =
    useState(false);

  // ========================================
  // GET IMAGE URL
  // ========================================

  const getImageUrl = (fileId) => {

    if (!fileId) {
      return "";
    }

    if (
      fileId.startsWith("https://") ||
      fileId.startsWith("http://")
    ) {
      return fileId;
    }

    return (
      `${ENDPOINT}/storage/buckets/` +
      `${BUCKET_ID}/files/` +
      `${encodeURIComponent(fileId)}/view` +
      `?project=${PROJECT_ID}`
    );
  };

  // ========================================
  // FRANCHISE VERIFICATION
  // ========================================

  const handleATCSearch = async () => {

    const cleanATC = atc
      .trim()
      .replace(/\s+/g, "")
      .toUpperCase();

    if (!cleanATC) {
      return alert("Enter ATC Code");
    }

    setLoading(true);

    setFranchise(null);

    setStudent(null);

    setError("");

    try {

      const res =
        await databases.listDocuments(
          DATABASE_ID,

          "franchise_approved",

          [
            Query.equal(
              "atcCode",
              cleanATC
            ),

            Query.limit(1)
          ]
        );

      if (!res.documents.length) {

        setError("Invalid ATC Code");

        setFranchise(null);

        return;
      }

      setFranchise(
        res.documents[0]
      );

    } catch (error) {

      console.error(
        "ATC SEARCH ERROR:",
        error
      );

      setError(
        "Unable to verify franchise."
      );

    } finally {

      setLoading(false);

    }
  };

  // ========================================
  // STUDENT ENROLLMENT VERIFICATION
  // ========================================

// ========================================
// STUDENT ENROLLMENT VERIFICATION
// ========================================

const verify = useCallback(

  async (number, signal) => {

    setStudent(null);

    setShowModal(false);

    setFranchise(null);

    setFranchiseData(null);

    setError("");

    if (!number?.trim()) {

      setError(
        "Please enter enrollment number."
      );

      return;
    }

    setLoading(true);

    try {

      const response = await fetch(

        "/api/verify-enrollment",

        {

          method: "POST",

          headers: {
            "Content-Type": "application/json"
          },

          body: JSON.stringify({

            enrollmentNumber:
              number.trim()

          }),

          cache: "no-store",

          signal

        }

      );

      if (signal?.aborted) {
        return;
      }

      // CHECK RESPONSE

      const contentType =
        response.headers.get("content-type") || "";

      if (
        !contentType.includes("application/json")
      ) {

        console.error(
          "Verification API returned a non-JSON response",
          response.status
        );

        setError(
          `Verification API error (HTTP ${response.status}). Please check the API route.`
        );

        return;
      }

      const data = await response.json();

      if (signal?.aborted) {
        return;
      }

      // API ERROR

      if (!response.ok) {

        setError(
          data.error ||
          `Verification failed (${response.status})`
        );

        return;
      }

      // SUCCESS

      setStudent(data);

      setFranchiseData(
        data.center || null
      );

      setShowModal(true);

    } catch (error) {

      if (
        signal?.aborted ||
        error.name === "AbortError"
      ) {
        return;
      }

      console.error(
        "VERIFICATION REQUEST ERROR:",
        error
      );

      setError(
        "Unable to connect to the verification server."
      );

    } finally {

      if (!signal?.aborted) {

        setLoading(false);

      }
    }
  },

  []
);

  // ========================================
  // AUTOMATIC QR CODE VERIFICATION
  // ========================================

  useEffect(() => {

    const number =
      new URLSearchParams(
        window.location.search
      ).get("enrollment");

    if (!number) {
      return;
    }

    const controller =
      new AbortController();

    setEnrollment(number);

    verify(
      number,
      controller.signal
    );

    return () => {
      controller.abort();
    };

  }, [verify]);

  // ========================================
  // CHANGE TAB
  // ========================================

  const changeTab = (tab) => {

    setActiveTab(tab);

    setError("");

    setFranchise(null);

    setStudent(null);

    setShowModal(false);

  };

  return (

    <div className="min-h-screen bg-gradient-to-br from-gray-100 to-gray-300 flex items-center justify-center p-6">

      <div className="w-full max-w-4xl">

        {/* HEADER */}

        <div className="text-center mb-8">

          <h1 className="text-4xl font-bold text-gray-800">

            BNMI Verification Portal

          </h1>

          <p className="text-gray-600 mt-2">

            Verify Franchise & Student Credentials

          </p>

        </div>

        {/* VERIFICATION CARD */}

        <div className="bg-white rounded-2xl shadow-xl p-6">

          {/* TABS */}

          <div className="flex mb-6 border-b">

            <button
              disabled={loading}

              onClick={() =>
                changeTab("student")
              }

              className={`flex-1 py-3 font-semibold transition ${
                activeTab === "student"
                  ? "border-b-2 border-blue-600 text-blue-600"
                  : "text-gray-500"
              }`}
            >

              Student Verification

            </button>

            <button
              disabled={loading}

              onClick={() =>
                changeTab("atc")
              }

              className={`flex-1 py-3 font-semibold transition ${
                activeTab === "atc"
                  ? "border-b-2 border-black text-black"
                  : "text-gray-500"
              }`}
            >

              Franchise Verification

            </button>

          </div>

          {/* STUDENT VERIFICATION */}

          {activeTab === "student" && (

            <form
              className="space-y-4 text-gray-900"

              onSubmit={(event) => {

                event.preventDefault();

                if (!loading) {
                  verify(enrollment);
                }

              }}
            >

              <label
                htmlFor="enrollment"
                className="block font-semibold"
              >

                Enrollment Number

              </label>

              <input
                id="enrollment"

                type="text"

                required

                maxLength={80}

                disabled={loading}

                placeholder="Enter Enrollment Number"

                value={enrollment}

                onChange={(event) => {

                  setEnrollment(
                    event.target.value
                  );

                  setError("");

                }}

                autoCorrect="off"

                spellCheck={false}

                className="w-full border border-gray-300 p-4 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
              />

              <p className="text-sm text-gray-500">

                Enter the enrollment number printed
                on your admission form or ID card.

              </p>

              {error && (

                <div
                  role="alert"
                  className="bg-red-50 border border-red-200 text-red-700 p-3 rounded-xl"
                >

                  {error}

                </div>

              )}

              <button
                type="submit"

                disabled={loading}

                className="w-full bg-blue-600 text-white py-4 rounded-xl font-semibold hover:bg-blue-700 transition disabled:opacity-60"
              >

                {loading
                  ? "Verifying..."
                  : "Verify Student"}

              </button>

            </form>

          )}

          {/* FRANCHISE VERIFICATION */}

          {activeTab === "atc" && (

            <form
              className="space-y-4"

              onSubmit={(event) => {

                event.preventDefault();

                if (!loading) {
                  handleATCSearch();
                }

              }}
            >

              <label
                htmlFor="atc"
                className="block font-semibold text-gray-800"
              >

                ATC Code

              </label>

              <input
                id="atc"

                type="text"

                required

                placeholder="Enter ATC Code"

                value={atc}

                onChange={(event) => {

                  setAtc(
                    event.target.value.toUpperCase()
                  );

                  setError("");

                }}

                autoCapitalize="characters"

                autoCorrect="off"

                spellCheck={false}

                className="w-full border border-gray-300 p-4 rounded-xl text-black focus:outline-none focus:ring-2 focus:ring-black"
              />

              {error && (

                <div className="bg-red-50 border border-red-200 text-red-700 p-3 rounded-xl">

                  {error}

                </div>

              )}

              <button
                type="submit"

                disabled={loading}

                className="w-full bg-black text-white py-4 rounded-xl font-semibold hover:bg-gray-800 transition disabled:opacity-60"
              >

                {loading
                  ? "Verifying..."
                  : "Verify ATC"}

              </button>

            </form>

          )}

        </div>

        {/* FRANCHISE RESULT */}

        {franchise && (

          <div className="mt-6 bg-white p-6 rounded-2xl shadow-lg text-gray-800">

            <h2 className="text-xl font-bold text-green-600 mb-5 text-center">

              ✔ Verified Franchise

            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">

              <p>
                <b>Institute:</b>{" "}
                {franchise.instituteName}
              </p>

              <p>
                <b>Owner:</b>{" "}
                {franchise.name}
              </p>

              <p>
                <b>ATC Code:</b>{" "}
                {franchise.atcCode}
              </p>

              <p>
                <b>Email:</b>{" "}
                {franchise.email}
              </p>

              <p>
                <b>Mobile:</b>{" "}
                {franchise.mobile}
              </p>

              <p>
                <b>City:</b>{" "}
                {franchise.city}
              </p>

            </div>

          </div>

        )}

        {/* STUDENT VERIFICATION MODAL */}

        {showModal && student && (

          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md p-3">

            <div className="relative max-h-[90vh] overflow-y-auto text-gray-900 w-full max-w-3xl rounded-3xl p-5 md:p-8 shadow-2xl bg-gradient-to-br from-indigo-100 via-white to-blue-100 border border-gray-200">

              {/* CLOSE BUTTON */}

              <button
                onClick={() =>
                  setShowModal(false)
                }

                aria-label="Close verification"

                className="absolute top-4 right-5 text-2xl text-gray-500 hover:text-red-500"
              >

                ✕

              </button>

              {/* HEADER */}

              <div className="text-center mb-6">

                <h2 className="text-2xl md:text-3xl font-extrabold text-green-600">

                  ✔ Enrollment Verified

                </h2>

                <p className="text-gray-500 text-sm mt-2">

                  Official BNMI Verification

                </p>

              </div>

              {/* STUDENT PROFILE */}

              <div className="flex flex-col items-center gap-3 mb-6">

                {student.photoId && (

                  <img
                    src={getImageUrl(
                      student.photoId
                    )}

                    alt="Student"

                    className="w-32 h-32 rounded-full object-cover object-top border-4 border-indigo-500 shadow-lg"
                  />

                )}

                <h3 className="text-2xl font-bold text-gray-800 text-center">

                  {student.studentName}

                </h3>

                <span className="bg-indigo-600 text-white px-5 py-2 rounded-full text-sm font-semibold shadow text-center">

                  {student.courseName}

                </span>

              </div>

              {/* ENROLLMENT NUMBER */}

              <div className="bg-indigo-600 text-white rounded-2xl p-5 mb-5 text-center shadow-lg">

                <p className="text-xs uppercase tracking-widest text-indigo-100">

                  Enrollment Number

                </p>

                <h3 className="text-lg md:text-xl font-bold mt-2 break-all">

                  {student.enrollmentNumber}

                </h3>

              </div>

              {/* STUDENT DETAILS */}

              <div className="bg-white rounded-2xl p-5 shadow-md border mb-5">

                <h3 className="text-lg font-bold text-indigo-600 mb-4 border-b pb-2">

                  Student Details

                </h3>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">

                  <p>

                    <b>Student Name:</b>{" "}

                    {student.studentName}

                  </p>

                  <p>

                    <b>Course:</b>{" "}

                    {student.courseName}

                  </p>

                  <p>

                    <b>Duration:</b>{" "}

                    {student.duration || "—"}

                  </p>

                  <p>

                    <b>Enrollment:</b>{" "}

                    <span className="font-bold text-green-600">

                      Verified

                    </span>

                  </p>

                </div>

              </div>

              {/* CERTIFICATE DETAILS */}

              <div className="bg-white rounded-2xl p-5 shadow-md border mb-5">

                <h3 className="text-lg font-bold text-indigo-600 mb-4 border-b pb-2">

                  Certificate Details

                </h3>

                {student.certificate ? (

                  <>

                    <div className="mb-4 bg-green-50 text-green-700 font-semibold p-3 rounded-xl">

                      ✔ Certificate Approved

                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">

                      <p>

                        <b>Certificate No:</b>{" "}

                        {
                          student.certificate
                            .certificateNo
                        }

                      </p>

                      <p>

                        <b>Date of Issue:</b>{" "}

                        {
                          student.certificate
                            .issueDate || "—"
                        }

                      </p>

                      <p>

                        <b>Grade:</b>{" "}

                        {
                          student.certificate
                            .grade || "—"
                        }

                      </p>

                      <p>

                        <b>Percentage:</b>{" "}

                        {student.certificate
                          .percentage != null

                          ? String(
                              student.certificate
                                .percentage
                            ).replace(/%$/, "") + "%"

                          : "—"}

                      </p>

                    </div>

                  </>

                ) : (

                  <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-amber-700 text-sm">

                    The student is enrolled with BNMI.

                    No approved certificate is currently
                    available for this enrollment.

                  </div>

                )}

              </div>

              {/* FRANCHISE DETAILS */}

              <div className="bg-white rounded-2xl p-5 shadow-md border">

                <h3 className="text-lg font-bold text-purple-600 mb-4 border-b pb-2">

                  Franchise Details

                </h3>

                {franchiseData?.logo && (

                  <div className="flex justify-center mb-5">

                    <img
                      src={getImageUrl(
                        franchiseData.logo
                      )}

                      alt="Institute Logo"

                      className="w-24 h-24 object-contain rounded-full border bg-white p-2"
                    />

                  </div>

                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">

                  <p>

                    <b>Institute:</b>{" "}

                    {student.instituteName || "—"}

                  </p>

                  <p className="break-all">

                    <b>Email:</b>{" "}

                    {franchiseData?.email || "—"}

                  </p>

                  <p>

                    <b>Phone:</b>{" "}

                    {franchiseData?.mobile || "—"}

                  </p>

                  <p>

                    <b>City:</b>{" "}

                    {franchiseData?.city || "—"}

                  </p>

                  <p className="md:col-span-2">

                    <b>Address:</b>{" "}

                    {
                      franchiseData?.address ||
                      "Not Available"
                    }

                  </p>

                </div>

              </div>

              {/* CLOSE BUTTON */}

              <button
                onClick={() =>
                  setShowModal(false)
                }

                className="mt-6 w-full bg-indigo-600 text-white py-3 rounded-xl font-semibold hover:bg-indigo-700 transition"
              >

                Close Verification

              </button>

            </div>

          </div>

        )}

      </div>

    </div>

  );
}