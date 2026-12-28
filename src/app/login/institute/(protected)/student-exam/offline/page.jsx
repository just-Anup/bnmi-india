"use client";

import {
  RequestCorrection,
} from "@/lib/ExamCorrections";

import {
  useEffect,
  useState,
  useRef,
} from "react";

import {
  databases,
  account,
} from "@/lib/appwrite";

import {
  Query,
} from "appwrite";

import {
  useRouter,
} from "next/navigation";

import {
  all,
  staff,
} from "@/lib/exam-client";

// ==========================================
// APPWRITE CONFIGURATION
// ==========================================

const DATABASE_ID =
  process.env.NEXT_PUBLIC_APPWRITE_DATABASE_ID;

const ADMISSION_COLLECTION =
  "student_admissions";

const RESULT_COLLECTION =
  "exam_results";

const BUCKET_ID =
  "6986e8a4001925504f6b";

// ==========================================
// SUPPORTED ONLINE COURSE TYPES
// ==========================================

const REGULAR_COURSES = [
  "single",
  "beauty",
  "multiple",
];

// ==========================================
// MAIN EXAMINATION PAGE
// ==========================================

export default function OfflineExamList() {

  const router = useRouter();

  const [students, setStudents] =
    useState([]);

  const [results, setResults] =
    useState({});

    // APPROVED CERTIFICATES

const [approvedIds, setApprovedIds] =
  useState(new Set());

  const [examMode, setExamMode] =
    useState({});

  const [loading, setLoading] =
    useState(true);

  const [pending, setPending] =
    useState("");

  const [message, setMessage] =
    useState("");

  const [error, setError] =
    useState("");

  const lock = useRef(false);

  // ========================================
  // FETCH STUDENTS AND RESULTS
  // ========================================

  async function fetchData() {

    const user = await account.get();

    const filter = [
      Query.equal(
        "createdById",
        user.$id
      ),
    ];

// ==========================================
// LOAD STUDENTS, RESULTS AND CERTIFICATES
// ==========================================

const [
  admissions,
  examResults,
  approvedCertificates,
] = await Promise.all([

  all(
    ADMISSION_COLLECTION,
    filter
  ),

  all(
    RESULT_COLLECTION,
    filter
  ),

  all(
    "certificates",

    [
      ...filter,

      Query.equal(
        "status",
        "approved"
      ),

      Query.select([
        "$id",
        "studentId",
      ]),
    ]
  ),
]);

// ==========================================
// STORE APPROVED STUDENT IDS
// ==========================================

const approvedStudentIds =
  new Set(

    approvedCertificates.documents.map(
      (certificate) =>
        certificate.studentId
    )
  );

setApprovedIds(
  approvedStudentIds
);

    // ======================================
    // MAP STUDENT RESULTS
    // ======================================

    const resultMap = {};

    examResults.documents.forEach(
      (result) => {

        resultMap[result.studentId] =
          result;
      }
    );

    // ======================================
    // LOAD SAVED EXAM MODES
    // ======================================

    const savedMode = {};

    admissions.documents.forEach(
      (student) => {

        savedMode[student.$id] =
          student.examMode
            ?.trim()
            .toLowerCase() || "";
      }
    );

    setStudents(admissions.documents);

    setResults(resultMap);

    setExamMode(savedMode);
  }

  // ========================================
  // INITIAL PAGE LOAD
  // ========================================

  useEffect(() => {

    fetchData()

      .catch((error) => {

        setError(
          error.message ||
          "Unable to load examination data."
        );
      })

      .finally(() => {

        setLoading(false);
      });

  }, []);

  // ========================================
  // REFRESH EXAMINATION DATA
  // ========================================

  async function refreshData() {

    if (lock.current) return;

    lock.current = true;

    setLoading(true);

    setError("");

    setMessage("");

    try {

      await fetchData();

    } catch (error) {

      setError(
        error.message ||
        "Unable to refresh examination data."
      );

    } finally {

      setLoading(false);

      lock.current = false;
    }
  }

  // ========================================
  // CHANGE ONLINE / OFFLINE MODE
  // ========================================

  async function changeMode(
    student,
    value
  ) {

    if (lock.current) return;

    const id = student.$id;

    const semester =
      student.courseType === "semester";

    // ======================================
    // CONFIRM UNUSED EXAM CANCELLATION
    // ======================================

    if (
      !semester &&
      student.onlineExamStarted &&
      value !== "online"
    ) {

      const confirmed = window.confirm(

        "Do you want to cancel the online examination assignment?\n\n" +

        "This is allowed only if the student has not started the examination.\n\n" +

        "An active examination will remain protected."
      );

      if (!confirmed) return;
    }

    lock.current = true;

    setPending(id);

    setMessage("");

    setError("");

    try {

      let response;

      // ====================================
      // EXISTING SEMESTER FUNCTIONALITY
      // ====================================

      if (semester) {

        await databases.updateDocument(
          DATABASE_ID,
          ADMISSION_COLLECTION,
          id,

          {
            examMode: value,
          }
        );

      } else {

        // ==================================
        // SINGLE, BEAUTY AND MULTIPLE
        // ==================================

        response = await staff(
          "mode",

          {
            id,

            mode: value,
          }
        );
      }

      // ====================================
      // UPDATE LOCAL EXAM MODE
      // ====================================

      setExamMode((previous) => ({

        ...previous,

        [id]: value,
      }));

      setStudents((previous) =>

        previous.map((item) =>

          item.$id === id

            ? {
                ...item,

                examMode: value,

                ...(
                  semester

                    ? {}

                    : {
                        onlineExamStarted:
                          !!response?.assigned,
                      }
                ),
              }

            : item
        )
      );

      setMessage(
        "Examination mode updated successfully."
      );

    } catch (error) {

      setError(
        error.message ||
        "Unable to change examination mode."
      );

      // Restore saved database values.

      try {

        await fetchData();

      } catch {

        setError(
          "Unable to verify the saved examination mode. Please refresh."
        );
      }

    } finally {

      lock.current = false;

      setPending("");
    }
  }

  // ========================================
  // START ONLINE EXAMINATION
  // ========================================

  async function startExam(student) {

    if (lock.current) return;

    const id = student.$id;

    lock.current = true;

    setPending(id);

    setError("");

    setMessage("");

    try {

      if (
        student.courseType === "semester"
      ) {

        // EXISTING SEMESTER SYSTEM

        await databases.updateDocument(
          DATABASE_ID,
          ADMISSION_COLLECTION,
          id,

          {
            onlineExamStarted: true,
          }
        );

        setMessage(
          "Semester examination started successfully."
        );

      } else {

        // REGULAR ONLINE EXAMINATION

        const response = await staff(
          "assign",

          {
            id,
          }
        );

        setMessage(

          response.alreadyAssigned

            ? "Examination already assigned. The student can open Online Exams."

            : "Examination assigned successfully. The student can open Online Exams."
        );
      }

      setStudents((previous) =>

        previous.map((item) =>

          item.$id === id

            ? {
                ...item,

                onlineExamStarted: true,
              }

            : item
        )
      );

    } catch (error) {

      setError(
        error.message ||
        "Failed to start examination."
      );

    } finally {

      lock.current = false;

      setPending("");
    }
  }

  // ========================================
  // LOADING SCREEN
  // ========================================

  if (loading) {

    return (

      <div className="flex min-h-screen flex-col items-center justify-center bg-black text-white">

        <div className="mb-5 h-12 w-12 animate-spin rounded-full border-4 border-orange-500 border-t-transparent" />

        <p className="text-gray-400">

          Loading examination records...

        </p>

      </div>

    );
  }

  // ========================================
  // MAIN USER INTERFACE
  // ========================================

  return (

    <div className="min-h-screen overflow-x-auto bg-black p-5 text-white md:p-10">

      {/* PAGE HEADER */}

      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">

        <div>

          <h2 className="text-2xl font-bold">

            Exam Marks and Online Examination

          </h2>

          <p className="mt-2 text-sm text-gray-400">

            Manage examination modes, student
            results and marks corrections.

          </p>

        </div>

        <button
          type="button"

          onClick={refreshData}

          disabled={!!pending}

          className="rounded-lg bg-gray-800 px-5 py-3 font-semibold text-white transition hover:bg-gray-700 disabled:opacity-50"
        >

          Refresh Status

        </button>

      </div>

      {/* SUCCESS MESSAGE */}

      {message && (

        <div
          role="status"

          className="mb-5 rounded-xl border border-green-500/30 bg-green-500/10 p-4 text-green-400"
        >

          {message}

        </div>

      )}

      {/* ERROR MESSAGE */}

      {error && (

        <div
          role="alert"

          className="mb-5 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-red-400"
        >

          {error}

        </div>

      )}

      {/* STUDENT TABLE */}

      <div className="overflow-x-auto rounded-xl border border-gray-800">

        <table className="w-full bg-[#121212]">

          {/* TABLE HEADER */}

          <thead className="bg-orange-500 text-black">

            <tr>

              <th className="border border-gray-800 p-3">
                #
              </th>

              <th className="border border-gray-800 p-3">
                Photo
              </th>

              <th className="border border-gray-800 p-3">
                Student
              </th>

              <th className="border border-gray-800 p-3">
                Course
              </th>

              <th className="border border-gray-800 p-3">
                Exam Mode
              </th>

              <th className="border border-gray-800 p-3">
                Exam Status
              </th>

              <th className="border border-gray-800 p-3">
                Action
              </th>

            </tr>

          </thead>

          {/* TABLE BODY */}

          <tbody>

            {students.map((student, index) => {

              // ==============================
              // STUDENT INFORMATION
              // ==============================

              const id = student.$id;

              const result = results[id];

              // ==========================================
// CORRECT SAVED EXAMINATION MODE
// ==========================================

const mode =

  REGULAR_COURSES.includes(
    student.courseType
  ) &&

  result?.$id?.startsWith("onx")

    ? "online"

    : examMode[id] || "";
                

              // ==============================
              // COURSE TYPE
              // ==============================

              const regular =
                REGULAR_COURSES.includes(
                  student.courseType
                );

              const semester =
                student.courseType === "semester";

              // ==============================
              // ONLINE RESULT IDENTIFIER
              // ==============================

              const onlineResult =
                regular &&
                !!result?.$id?.startsWith("onx");

              // ==============================
              // FAILED RESULT
              // ==============================

              const failed =
                result?.grade === "F";

              // ==============================
              // LOCK SUBMITTED EXAMINATION
              // ==============================

              const locked =
                regular &&
                (
                  !!result ||
                  !!student.examSubmitted
                );

              // ==============================
              // CHECK ASSIGNMENT
              // ==============================

             const assigned =
  regular &&
  mode === "online" &&
  student.onlineExamStarted &&
  !locked;

              // ==============================
              // CHECK MARKS UPDATE PERMISSION
              // ==============================

          // ==========================================
// CHECK FINAL CERTIFICATE APPROVAL
// ==========================================

const certificateApproved =

  approvedIds.has(id) ||

  result?.status === "approved" ||

  result?.resultStatus === "Approved";

// ==========================================
// ALLOW ONLINE MARKS CORRECTION
// ==========================================

const canUpdateMarks =

  onlineResult &&

  regular &&

  !certificateApproved;
              // ==============================
              // STUDENT PHOTO
              // ==============================

              const photoUrl =
                student.photoId

                  ? `${process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT}/storage/buckets/${BUCKET_ID}/files/${student.photoId}/view?project=${process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID}`

                  : null;

              return (

                <tr
                  key={id}

                  className="border-t border-gray-800 transition-all duration-300 hover:bg-[#1a1a1a]"
                >

                  {/* SERIAL NUMBER */}

                  <td className="border border-gray-800 p-3 text-center">

                    {index + 1}

                  </td>

                  {/* STUDENT PHOTO */}

                  <td className="border border-gray-800 p-3">

                    {photoUrl ? (

                      <img
                        src={photoUrl}

                        alt={
                          student.studentName ||
                          "Student"
                        }

                        className="h-16 w-16 min-w-16 rounded-full border-2 border-orange-500 object-cover shadow-lg"
                      />

                    ) : (

                      <span className="text-sm text-gray-500">

                        No Photo

                      </span>

                    )}

                  </td>

                  {/* STUDENT NAME */}

                  <td className="border border-gray-800 p-3">

                    <p className="font-medium">

                      {student.studentName}

                    </p>

                    {student.rollNumber && (

                      <p className="mt-1 text-xs text-gray-400">

                        Roll No. {student.rollNumber}

                      </p>

                    )}

                  </td>

                  {/* COURSE NAME */}

                  <td className="border border-gray-800 p-3">

                    <p>

                      {semester &&
                      student.courseName?.length > 20

                        ? "Semester Course"

                        : student.courseName}

                    </p>

                    <p className="mt-2 text-xs uppercase text-orange-400">

                      {student.courseType}

                    </p>

                  </td>

                  {/* EXAM MODE */}

                  <td className="border border-gray-800 p-3">

                    <select
                      aria-label={
                        "Exam mode for " +
                        student.studentName
                      }

                      value={mode}

                      disabled={
                        !!pending ||
                        locked
                      }

                      onChange={(event) =>

                        changeMode(
                          student,
                          event.target.value
                        )
                      }

                      className="
                        rounded-lg
                        border
                        border-gray-700
                        bg-black
                        px-4
                        py-2
                        text-white
                        outline-none
                        focus:border-orange-500
                        disabled:cursor-not-allowed
                        disabled:opacity-50
                      "
                    >

                      <option value="">
                        Select
                      </option>

                      <option value="offline">
                        Offline
                      </option>

                      <option value="online">
                        Online
                      </option>

                    </select>

                  </td>

                  {/* EXAMINATION STATUS */}

                  <td className="border border-gray-800 p-3">

                    {result ? (

                      <div>

                        <p className="mb-2 font-semibold text-green-400">

                          Appeared

                        </p>

                        <table className="border border-gray-700 text-sm">

                          <thead>

                            <tr>

                              <th className="border border-gray-700 px-2 py-1">
                                Marks
                              </th>

                              <th className="border border-gray-700 px-2 py-1">
                                Result
                              </th>

                              <th className="border border-gray-700 px-2 py-1">
                                Grade
                              </th>

                            </tr>

                          </thead>

                          <tbody>

                            <tr>

                              <td className="border border-gray-700 px-2 py-1">

                                {result.percentage}%

                              </td>

                              <td
                                className={

                                  "border border-gray-700 px-2 py-1 font-semibold " +

                                  (
                                    result.percentage >= 40

                                      ? "text-green-400"

                                      : "text-red-400"
                                  )

                                }
                              >

                                {result.percentage >= 40

                                  ? "Passed"

                                  : "Failed"}

                              </td>

                              <td className="border border-gray-700 px-2 py-1">

                                {result.grade}

                              </td>

                            </tr>

                          </tbody>

                        </table>

                        {onlineResult && (

                          <p className="mt-2 text-xs text-blue-400">

                            Online Examination

                          </p>

                        )}

                      </div>

                    ) : assigned ? (

                      <span className="font-semibold text-blue-400">

                        Exam Assigned

                      </span>

                    ) : locked ? (

                      <span className="font-semibold text-orange-400">

                        Submitted

                      </span>

                    ) : (

                      <span className="font-medium text-yellow-400">

                        Applied

                      </span>

                    )}

                  </td>

                  {/* ==========================
                      ACTION BUTTONS
                  ========================== */}

                  <td className="border border-gray-800 p-3">

                    {pending === id ? (

                      <span className="font-medium text-orange-400">

                        Saving...

                      </span>

) : onlineResult ? (

  <div className="flex min-w-[145px] flex-col items-center gap-3">

    {/* ======================================
        CERTIFICATE APPROVED
    ====================================== */}

{certificateApproved ? (

  <div className="flex flex-col items-center gap-2">

    <span
      className="
        rounded-full
        bg-green-500/20
        px-4
        py-2
        text-sm
        font-semibold
        text-green-400
      "
    >

      Approved

    </span>

    {/* REQUEST MARKS CORRECTION */}

    <RequestCorrection
      student={student}
      result={result}
    />

  </div>

) : (
      <>

        {/* ==================================
            CERTIFICATE APPLIED
        ================================== */}

        {result.certificateApplied && (

          <span
            className="
              inline-block
              rounded-full
              bg-blue-500/20
              px-4
              py-2
              text-sm
              font-semibold
              text-blue-400
            "
          >

            Applied

          </span>

        )}

        {/* ==================================
            FAILED RESULT
        ================================== */}

        {failed && (

          <span
            className="
              rounded-full
              bg-red-500/20
              px-4
              py-2
              text-sm
              font-semibold
              text-red-400
            "
          >

            Failed

          </span>

        )}

        {/* ==================================
            UPDATE MARKS BUTTON
        ================================== */}

        {canUpdateMarks && (

          <UpdateMarks
            student={student}

            result={result}

            disabled={!!pending}
          />

        )}

        {/* ==================================
            APPLY FOR CERTIFICATE
        ================================== */}

        {!failed &&
          !result.certificateApplied && (

          <button
            type="button"

            disabled={!!pending}

            onClick={() =>

              router.push(
                "/login/institute/certificate"
              )
            }

            className="
              w-full
              rounded-lg
              bg-blue-600
              px-4
              py-3
              text-sm
              font-semibold
              text-white
              transition-all
              duration-300
              hover:bg-blue-700
              disabled:opacity-50
            "
          >

            Review &amp; Apply

          </button>

        )}

      </>

    )}

  </div>
                    ) : mode === "offline" &&
                      !(regular && student.examSubmitted) ? (

                      // ======================
                      // OFFLINE RESULT
                      // ======================

                      <button
                        type="button"

                        disabled={!!pending}

                        onClick={() =>

                          router.push(
                            `/login/institute/student-exam/offline/${id}`
                          )
                        }

                        className="
                          rounded-lg
                          bg-orange-500
                          px-5
                          py-2
                          font-semibold
                          text-black
                          shadow-lg
                          transition-all
                          duration-300
                          hover:bg-orange-600
                          disabled:opacity-50
                        "
                      >

                        {result

                          ? "Update Result"

                          : "Add Result"}

                      </button>

                    ) : locked ? (

                      // ======================
                      // EXISTING RESULT
                      // ======================

                      <button
                        type="button"

                        onClick={() =>

                          router.push(
                            "/login/institute/student-exam/result"
                          )
                        }

                        className="rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white"
                      >

                        View Result

                      </button>

                    ) : mode === "online" ? (

                      // ======================
                      // START ONLINE EXAM
                      // ======================

                      <button
                        type="button"

                        disabled={!!pending}

                        onClick={() =>
                          startExam(student)
                        }

                        className="
                          rounded-lg
                          bg-green-500
                          px-5
                          py-2
                          font-semibold
                          text-white
                          shadow-lg
                          transition-all
                          duration-300
                          hover:bg-green-600
                          disabled:opacity-50
                        "
                      >

                        {assigned

                          ? "Check Assignment"

                          : "Start Exam"}

                      </button>

                    ) : (

                      // ======================
                      // NO MODE SELECTED
                      // ======================

                      <button
                        type="button"

                        disabled

                        className="
                          cursor-not-allowed
                          rounded-lg
                          bg-gray-700
                          px-5
                          py-2
                          font-semibold
                          text-gray-400
                        "
                      >

                        Select Mode

                      </button>

                    )}

                  </td>

                </tr>

              );
            })}

          </tbody>

        </table>

      </div>

      {/* EMPTY RECORDS */}

      {students.length === 0 && !error && (

        <div className="py-10 text-center text-gray-400">

          No students found.

        </div>

      )}

    </div>

  );
}

// ==========================================
// UPDATE FAILED ONLINE EXAMINATION MARKS
// ==========================================

function UpdateMarks({
  student,
  result,
  disabled,
}) {

  const [busy, setBusy] =
    useState(false);

  const [error, setError] =
    useState("");

  const [marks, setMarks] =
    useState("");

  const [reason, setReason] =
    useState("");

  const [open, setOpen] =
    useState(false);

  const saving = useRef(false);

  // ========================================
  // MARKS CALCULATION
  // ========================================

  const total = Number(marks);

  const valid =
    marks !== "" &&
    Number.isInteger(total) &&
    total >= 0 &&
    total <= 100;

  const objective = valid

    ? Math.floor(total / 2)

    : 0;

  const practical = valid

    ? Math.ceil(total / 2)

    : 0;

  // ========================================
  // GRADE PREVIEW
  // ========================================

  const grade = valid

    ? total >= 85

      ? "A+"

      : total >= 70

        ? "A"

        : total >= 55

          ? "B"

          : total >= 40

            ? "C"

            : "F"

    : "-";

  // ========================================
  // CLOSE UPDATE MARKS WINDOW
  // ========================================

  function closeModal() {

    if (saving.current) return;

    setOpen(false);

    setMarks("");

    setReason("");

    setError("");
  }

  // ========================================
  // SAVE CORRECTED MARKS
  // ========================================

  async function save(event) {

    event.preventDefault();

    if (
      saving.current ||
      busy ||
      disabled
    ) {
      return;
    }

    setError("");

    // ======================================
    // VALIDATE MARKS
    // ======================================

    if (!valid) {

      setError(
        "Enter whole-number marks between 0 and 100."
      );

      return;
    }

    if (
      total === Number(result.percentage)
    ) {

      setError(
        "New marks must be different from current marks."
      );

      return;
    }

    // ======================================
    // VALIDATE CORRECTION REASON
    // ======================================

    if (
      reason.trim().length < 5 ||
      reason.trim().length > 500
    ) {

      setError(
        "Enter a correction reason between 5 and 500 characters."
      );

      return;
    }

    // ======================================
    // CHECK RESULT VERSION
    // ======================================

    if (!result.$updatedAt) {

      setError(
        "Result information is outdated. Refresh the page."
      );

      return;
    }

    // ======================================
    // CONFIRM UPDATE
    // ======================================

// ==========================================
// CONFIRM MARKS CORRECTION
// ==========================================

const confirmed = window.confirm(

  "CONFIRM MARKS CORRECTION\n\n" +

  `Student: ${student.studentName}\n\n` +

  `Course: ${student.courseName}\n\n` +

  `Previous Marks: ${result.percentage}/100\n` +

  `Revised Marks: ${total}/100\n\n` +

  `Objective: ${objective}/50\n` +

  `Practical: ${practical}/50\n` +

  `Grade: ${grade}\n\n` +

  `Reason: ${reason.trim()}\n\n` +

  (
    result.certificateApplied

      ? "IMPORTANT: The existing pending certificate application will be withdrawn and archived. You must apply again with the revised marks.\n\n"

      : ""
  ) +

  "The original marks will remain in the correction history.\n\n" +

  "Do you want to continue?"
);

if (!confirmed) return;

    if (!confirmed) return;

    saving.current = true;

    setBusy(true);

    try {

      // ====================================
      // CALL MARKS CORRECTION API
      // ====================================

// ==========================================
// SAVE REVISED MARKS
// ==========================================

const response = await staff(
  "adjust",

  {
    id: student.$id,

    updated: result.$updatedAt,

    total,

    reason: reason.trim(),

    withdraw:
      !!result.certificateApplied,
  }
);

      if (!response.adjusted) {

        throw new Error(
          "Marks update could not be confirmed."
        );
      }

      // ====================================
      // SUCCESS
      // ====================================

      alert(

        "Examination marks updated successfully.\n\n" +

        `Previous Marks: ${result.percentage}/100\n` +

        `Revised Marks: ${total}/100\n` +

        `Grade: ${grade}\n` +

        `Result: ${total >= 40 ? "Passed" : "Failed"}`
      );

      window.location.reload();

    } catch (error) {

      setError(
        error.message ||
        "Unable to update examination marks."
      );

      saving.current = false;

      setBusy(false);
    }
  }

  // ========================================
  // UPDATE MARKS INTERFACE
  // ========================================

  return (

    <>

      {/* UPDATE MARKS BUTTON */}

      <button
        type="button"

        disabled={disabled || busy}

        onClick={() =>
          setOpen(true)
        }

        className="
          rounded-lg
          bg-orange-500
          px-5
          py-3
          font-semibold
          text-black
          shadow-lg
          transition-all
          duration-300
          hover:bg-orange-400
          disabled:opacity-50
        "
      >

        Update Marks

      </button>

      {/* ====================================
          UPDATE MARKS POPUP
      ==================================== */}

      {open && (

        <div
          className="
            fixed
            inset-0
            z-[9999]
            flex
            items-center
            justify-center
            bg-black/80
            p-4
            backdrop-blur-sm
          "
        >

          <div
            role="dialog"

            aria-modal="true"

            aria-label="Update examination marks"

            className="
              max-h-[90vh]
              w-full
              max-w-lg
              overflow-y-auto
              rounded-3xl
              border
              border-gray-700
              bg-gray-900
              p-6
              text-left
              shadow-2xl
            "
          >

            {/* POPUP HEADER */}

            <div className="mb-6 flex items-center justify-between">

              <div>

                <h2 className="text-xl font-bold text-white">

                  Update Examination Marks

                </h2>

                <p className="mt-1 text-sm text-gray-400">

                  Online Examination

                </p>

              </div>

              <button
                type="button"

                disabled={busy}

                onClick={closeModal}

                aria-label="Close"

                className="
                  flex
                  h-10
                  w-10
                  items-center
                  justify-center
                  rounded-full
                  bg-gray-800
                  text-xl
                  text-white
                  hover:bg-red-500
                "
              >

                ×

              </button>

            </div>

            {/* STUDENT INFORMATION */}

            <div className="mb-5 rounded-2xl border border-gray-700 bg-gray-800 p-4">

              <p className="text-xs text-gray-400">

                Student Name

              </p>

              <h3 className="mt-1 text-lg font-bold text-white">

                {student.studentName}

              </h3>

              <p className="mt-3 text-xs text-gray-400">

                Course Name

              </p>

              <p className="mt-1 text-sm font-medium text-orange-300">

                {student.courseName}

              </p>

            </div>

      {/* ========================================
    CURRENT EXAMINATION RESULT
======================================== */}

<div
  className={

    "mb-5 flex items-center justify-between rounded-2xl border p-4 " +

    (
      result.percentage >= 40

        ? "border-green-500/30 bg-green-500/10"

        : "border-red-500/30 bg-red-500/10"
    )

  }
>

  <div>

    <p className="text-sm text-gray-300">

      Current Marks

    </p>

    <p
      className={

        "mt-1 text-3xl font-bold " +

        (
          result.percentage >= 40

            ? "text-green-400"

            : "text-red-400"
        )

      }
    >

      {result.percentage}/100

    </p>

    <p className="mt-2 text-sm text-gray-300">

      Grade {result.grade}

    </p>

  </div>

  <span
    className={

      "rounded-full px-4 py-2 font-semibold " +

      (
        result.percentage >= 40

          ? "bg-green-500/20 text-green-400"

          : "bg-red-500/20 text-red-400"
      )

    }
  >

    {result.percentage >= 40

      ? "Passed"

      : "Failed"}

  </span>

</div>

{/* ========================================
    PENDING APPLICATION WARNING
======================================== */}

{result.certificateApplied && (

  <div className="mb-5 rounded-xl border border-yellow-500/30 bg-yellow-500/10 p-4">

    <h3 className="mb-2 font-semibold text-yellow-400">

      Certificate Already Applied

    </h3>

    <p className="text-sm leading-6 text-yellow-200">

      Updating these marks will withdraw the
      pending certificate application.

      You will need to apply again with the
      revised marks for BNMI admin approval.

    </p>

  </div>

)}
            {/* CORRECTION FORM */}

            <form onSubmit={save}>

              {/* MARKS INPUT */}

              <label className="mb-2 block text-sm font-medium text-white">

                Revised Marks (Out of 100)

                <input
                  type="number"

                  min="0"

                  max="100"

                  step="1"

                  required

                  disabled={busy}

                  value={marks}

                  onChange={(event) => {

                    setMarks(event.target.value);

                    setError("");
                  }}

                  placeholder="Enter reviewed marks"

                  className="
                    mt-2
                    w-full
                    rounded-xl
                    border
                    border-gray-600
                    bg-gray-800
                    px-4
                    py-3
                    text-lg
                    text-white
                    outline-none
                    focus:border-orange-500
                  "
                />

              </label>

              {/* MARKS PREVIEW */}

              {valid && (

                <div className="my-5 grid grid-cols-2 gap-3">

                  {/* OBJECTIVE */}

                  <div className="rounded-xl bg-gray-800 p-4">

                    <p className="text-xs text-gray-400">

                      Objective / Theory

                    </p>

                    <p className="mt-2 text-xl font-bold text-blue-400">

                      {objective}/50

                    </p>

                  </div>

                  {/* PRACTICAL */}

                  <div className="rounded-xl bg-gray-800 p-4">

                    <p className="text-xs text-gray-400">

                      Practical

                    </p>

                    <p className="mt-2 text-xl font-bold text-purple-400">

                      {practical}/50

                    </p>

                  </div>

                  {/* TOTAL */}

                  <div className="rounded-xl bg-gray-800 p-4">

                    <p className="text-xs text-gray-400">

                      Total Marks

                    </p>

                    <p className="mt-2 text-xl font-bold text-orange-400">

                      {total}/100

                    </p>

                  </div>

                  {/* GRADE */}

                  <div className="rounded-xl bg-gray-800 p-4">

                    <p className="text-xs text-gray-400">

                      Grade

                    </p>

                    <p className="mt-2 text-xl font-bold text-white">

                      {grade}

                    </p>

                  </div>

                  {/* RESULT */}

                  <div
                    className={

                      "col-span-2 rounded-xl p-4 text-center " +

                      (
                        total >= 40

                          ? "bg-green-500/10 text-green-400"

                          : "bg-red-500/10 text-red-400"
                      )

                    }
                  >

                    <p className="text-lg font-bold">

                      {total >= 40

                        ? "PASSED"

                        : "FAILED"}

                    </p>

                  </div>

                </div>

              )}

              {/* REASON FOR CORRECTION */}

              <label className="mt-5 block text-sm font-medium text-white">

                Reason for Correction

                <textarea
                  required

                  minLength={5}

                  maxLength={500}

                  rows={3}

                  disabled={busy}

                  value={reason}

                  onChange={(event) => {

                    setReason(event.target.value);

                    setError("");
                  }}

                  placeholder="Explain why the marks are being corrected"

                  className="
                    mt-2
                    w-full
                    resize-none
                    rounded-xl
                    border
                    border-gray-600
                    bg-gray-800
                    px-4
                    py-3
                    text-white
                    outline-none
                    focus:border-orange-500
                  "
                />

              </label>

              <p className="mt-1 text-right text-xs text-gray-500">

                {reason.length}/500

              </p>

              {/* CORRECTION INFORMATION */}

              <div className="mt-4 rounded-xl border border-orange-500/20 bg-orange-500/10 p-3">

                <p className="text-xs leading-5 text-orange-300">

                  Original examination marks will
                  remain in the correction history.
                  BNMI administration will review
                  the revised marks before certificate
                  approval.

                </p>

              </div>

              {/* ERROR MESSAGE */}

              {error && (

                <div
                  role="alert"

                  className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400"
                >

                  {error}

                </div>

              )}

              {/* ACTION BUTTONS */}

              <div className="mt-6 flex gap-3">

                <button
                  type="button"

                  onClick={closeModal}

                  disabled={busy}

                  className="
                    flex-1
                    rounded-xl
                    bg-gray-700
                    px-4
                    py-3
                    font-semibold
                    text-white
                    hover:bg-gray-600
                    disabled:opacity-50
                  "
                >

                  Cancel

                </button>

                <button
                  type="submit"

                  disabled={
                    busy ||
                    disabled ||
                    !valid ||
                    reason.trim().length < 5
                  }

                  className="
                    flex-1
                    rounded-xl
                    bg-green-600
                    px-4
                    py-3
                    font-semibold
                    text-white
                    transition-all
                    hover:bg-green-500
                    disabled:cursor-not-allowed
                    disabled:opacity-50
                  "
                >

                  {busy

                    ? "Updating..."

                    : "Save Marks"}

                </button>

              </div>

            </form>

          </div>

        </div>

      )}

    </>

  );
}