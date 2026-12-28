"use client";

import {
  useEffect,
  useState,
  useRef,
} from "react";

import {
  request,
} from "@/lib/exam-client";

import Link from "next/link";

// ==========================================
// BUTTON STYLE
// ==========================================

const primary =
  "rounded-xl bg-orange-400 px-5 py-3 font-bold text-slate-950 transition-all hover:bg-orange-300 disabled:opacity-50 disabled:cursor-not-allowed";

// ==========================================
// MAIN EXAM DASHBOARD
// ==========================================

export default function Exam({ Legacy }) {

  const [state, setState] =
    useState(null);

  const [error, setError] =
    useState("");

  const [busy, setBusy] =
    useState(false);

  // ========================================
  // LOAD EXAMINATION STATUS
  // ========================================

  useEffect(() => {

    // Stop automatic status refresh during
    // an active exam or after document approval.

    if (
      state &&
      !state.waiting &&
      (
        !state.done ||
        state.document ||
        state.semester
      )
    ) {
      return;
    }

    let active = true;

    let timer;

    async function reload() {

      try {

        const result =
          await request("status");

        if (active) {

          setState(result);

          setError("");
        }

      } catch (error) {

        if (active) {

          setError(
            error.message ||
            "Unable to load examination status."
          );

          timer = setTimeout(
            reload,
            12000
          );
        }
      }
    }

    timer = setTimeout(
      reload,
      state ? 12000 : 0
    );

    return () => {

      active = false;

      clearTimeout(timer);
    };

  }, [state]);

  // ========================================
  // BEGIN EXAMINATION
  // ========================================

  async function begin() {

    if (busy) return;

    setBusy(true);

    setError("");

    try {

      const result = await request(
        "begin",

        {
          index: 0,

          token: state.token,
        }
      );

      setState(result);

    } catch (error) {

      setError(
        error.message ||
        "Unable to start examination."
      );

    } finally {

      setBusy(false);
    }
  }

  // ========================================
  // EXISTING SEMESTER EXAMINATION
  // ========================================

  if (state?.semester) {
    return <Legacy />;
  }

  // ========================================
  // MAIN USER INTERFACE
  // ========================================

  return (

    <main className="min-h-screen bg-slate-950 p-4 text-white sm:p-8">

      <div className="mx-auto max-w-4xl space-y-6">

        {/* ==================================
            HEADER
        ================================== */}

        <header>

          <p className="text-sm font-semibold tracking-widest text-orange-300">

            BNMI · ONLINE EXAMINATION

          </p>

          <h1 className="mt-2 text-3xl font-bold">

            {state?.course || "Examination"}

          </h1>

          <p className="mt-1 text-slate-300">

            {state?.name}

          </p>

        </header>

        {/* ==================================
            ERROR MESSAGE
        ================================== */}

        {error && (

          <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-5">

            <p
              role="alert"
              className="text-red-300"
            >

              {error}

            </p>

            <button
              type="button"

              onClick={() =>
                window.location.reload()
              }

              className="mt-3 underline"
            >

              Reload

            </button>

          </div>

        )}

        {/* ==================================
            LOADING SCREEN
        ================================== */}

        {!state && !error && (

          <div className="flex min-h-64 flex-col items-center justify-center">

            <div className="mb-5 h-12 w-12 animate-spin rounded-full border-4 border-orange-400 border-t-transparent" />

            <p>
              Checking examination status...
            </p>

          </div>

        )}

        {/* ==================================
            PREVIOUS EXAMINATION HISTORY
        ================================== */}

        {!state?.questions &&
          state?.history?.length > 0 && (

          <details className="rounded-xl border border-slate-800 bg-slate-900 p-5">

            <summary className="cursor-pointer font-semibold text-orange-300">

              Previous Examination Attempts

            </summary>

            {state.history.map(
              (entry, index) => (

                <div
                  key={index}

                  className="mt-4 rounded-xl bg-slate-800 p-4"
                >

                  <p className="text-sm text-slate-400">

                    {new Date(
                      entry.date
                    ).toLocaleString("en-IN")}

                  </p>

                  <p className="mt-2 font-semibold text-white">

                    {entry.score == null

                      ? "Reset before submission"

                      : entry.score + " / 100"}

                  </p>

                </div>

              )
            )}

          </details>

        )}

        {/* ==================================
            WAITING FOR INSTITUTE
        ================================== */}

        {state?.waiting && (

          <section className="rounded-3xl border border-orange-400/20 bg-slate-900 p-8 text-center">

            <div className="mb-5 text-5xl">

              ⏳

            </div>

            <h2 className="mb-4 text-2xl font-bold">

              Examination Status

            </h2>

            <p className="text-slate-300">

              {state.previous

                ? "A previous submission is on file. Contact your institute for the result."

                : state.mode?.toLowerCase() === "offline"

                  ? "Your institute selected an offline examination."

                  : "Waiting for your institute to start the examination."}

            </p>

            {!state.previous &&
              state.mode?.toLowerCase() !== "offline" && (

              <p className="mt-4 text-sm text-orange-300">

                This page refreshes automatically.

              </p>

            )}

          </section>

        )}

        {/* ==================================
            EXAM RESULT OR QUESTION PAPER
        ================================== */}

        {state?.done ? (

          <Result state={state} />

        ) : state?.questions ? (

          <Paper
            state={state}
            update={setState}
          />

        ) : (

          state?.token && (

            <section className="space-y-6 rounded-3xl border border-slate-800 bg-slate-900 p-6 shadow-xl">

              {/* EXAMINATION DETAILS */}

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">

                <InfoCard
                  title="Questions"
                  value="100"
                />

                <InfoCard
                  title="Duration"
                  value="60 Min"
                />

                <InfoCard
                  title="Theory"
                  value="50"
                />

                <InfoCard
                  title="Practical"
                  value="50"
                />

              </div>

              {/* EXAM INSTRUCTIONS */}

              <h2 className="text-xl font-bold">

                Examination Instructions

              </h2>

              <ul className="list-inside list-disc space-y-3 text-slate-300">

                <li>
                  The examination contains 100 questions.
                </li>

                <li>
                  Each correct answer carries one mark.
                </li>

                <li>
                  There is no negative marking.
                </li>

                <li>
                  The examination duration is 60 minutes.
                </li>

                <li>
                  Marks are divided between theory
                  and practical.
                </li>

                <li>
                  If the total marks are odd, the
                  extra mark is awarded to practical.
                </li>

                <li>
                  For multiple-subject courses, the same
                  examination score applies to every subject.
                </li>

                <li>
                  The minimum passing percentage is 40%.
                </li>

                <li>
                  Your answers are saved automatically.
                </li>

                <li>
                  Your timer continues if you leave
                  the examination.
                </li>

                <li>
                  Only answers received by the server
                  before the deadline count.
                </li>

                <li>
                  The examination will be submitted
                  automatically when time expires.
                </li>

              </ul>

              {/* BEGIN EXAMINATION BUTTON */}

              <button
                type="button"

                disabled={busy}

                className={primary}

                onClick={begin}
              >

                {busy
                  ? "Opening..."
                  : "Begin Examination"}

              </button>

            </section>

          )

        )}

      </div>

    </main>

  );
}

// ==========================================
// INFORMATION CARD
// ==========================================

function InfoCard({
  title,
  value,
}) {

  return (

    <div className="rounded-2xl border border-slate-700 bg-slate-800 p-5 transition-all hover:-translate-y-1">

      <p className="text-sm text-slate-400">

        {title}

      </p>

      <h2 className="mt-2 text-2xl font-bold text-orange-300">

        {value}

      </h2>

    </div>

  );
}

// ==========================================
// STUDENT EXAMINATION RESULT
// ==========================================

function Result({ state }) {

  const failed =
    state.grade === "F";

  const adjusted =
    state.originalScore !== undefined &&
    state.originalScore !== null;

  const approvedDocument =
    !failed &&
    state.approval === "approved"

      ? state.document

      : null;

  return (

    <section className="space-y-6">

      {/* ====================================
          FINAL RESULT CARD
      ==================================== */}

      <div className="rounded-3xl border border-slate-700 bg-gradient-to-r from-slate-800 to-slate-900 p-7 shadow-xl">

        <p className="text-sm text-slate-300">

          Submitted on{" "}

          {new Date(
            state.finished
          ).toLocaleString("en-IN")}

        </p>

        <h2 className="mt-4 text-lg font-semibold text-slate-300">

          {adjusted
            ? "Revised Examination Marks"
            : "Examination Result"}

        </h2>

        <div className="mt-4 flex flex-wrap items-end gap-3">

          <h2 className="text-5xl font-bold text-white">

            {state.percentage}

          </h2>

          <span className="pb-1 text-2xl text-slate-400">

            / 100

          </span>

        </div>

        {/* PERCENTAGE BAR */}

        <div className="mt-6 h-3 overflow-hidden rounded-full bg-slate-700">

          <div
            className={

              "h-full rounded-full transition-all duration-700 " +

              (
                failed
                  ? "bg-red-500"
                  : "bg-emerald-500"
              )

            }

            style={{
              width: `${state.percentage}%`,
            }}
          />

        </div>

        {/* GRADE AND RESULT */}

        <div className="mt-5 flex flex-wrap gap-4">

          <span className="rounded-full bg-orange-400/20 px-5 py-2 font-bold text-orange-300">

            Grade {state.grade}

          </span>

          <span
            className={

              failed

                ? "rounded-full bg-red-500/20 px-5 py-2 font-bold text-red-300"

                : "rounded-full bg-emerald-500/20 px-5 py-2 font-bold text-emerald-300"

            }
          >

            {failed ? "FAILED" : "PASSED"}

          </span>

          <span className="rounded-full bg-blue-500/20 px-5 py-2 font-bold text-blue-300">

            {state.percentage}%

          </span>

        </div>

        {/* ==================================
            ORIGINAL AND CORRECTED MARKS
        ================================== */}

        {adjusted && (

          <div className="mt-6 rounded-2xl border border-orange-400/30 bg-orange-500/10 p-5">

            <h3 className="text-lg font-semibold text-orange-300">

              Examination Marks Updated

            </h3>

            <div className="mt-4 grid grid-cols-2 gap-4">

              {/* ORIGINAL MARKS */}

              <div className="rounded-xl bg-slate-900 p-4">

                <p className="text-sm text-slate-400">

                  Original Score

                </p>

                <p className="mt-2 text-2xl font-bold text-slate-200">

                  {state.originalScore}/100

                </p>

              </div>

              {/* REVISED MARKS */}

              <div className="rounded-xl bg-slate-900 p-4">

                <p className="text-sm text-slate-400">

                  Revised Marks

                </p>

                <p
                  className={

                    "mt-2 text-2xl font-bold " +

                    (
                      failed
                        ? "text-red-400"
                        : "text-emerald-400"
                    )

                  }
                >

                  {state.percentage}/100

                </p>

              </div>

            </div>

            <p className="mt-4 text-sm leading-6 text-slate-300">

              Your examination marks have been revised
              by your institute following a review.
              The revised marks are shown above.

            </p>

          </div>

        )}

      </div>

      {/* ====================================
          SUBJECT-WISE MARKS
      ==================================== */}

      <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">

        <div className="border-b border-slate-800 p-5">

          <h2 className="text-xl font-bold">

            Subject-wise Marks

          </h2>

        </div>

        <div className="overflow-x-auto">

          <table className="w-full text-left">

            <thead>

              <tr className="bg-slate-800">

                {[
                  "Subject",
                  "Theory / 50",
                  "Practical / 50",
                  "Total / 100",
                ].map((heading) => (

                  <th
                    key={heading}
                    className="whitespace-nowrap p-4"
                  >

                    {heading}

                  </th>

                ))}

              </tr>

            </thead>

            <tbody>

              {(state.rows || []).map(
                (row, index) => (

                  <tr
                    key={`${row.subject}-${index}`}

                    className="border-t border-slate-700 transition hover:bg-slate-800/60"
                  >

                    <td className="p-4">

                      {row.subject}

                    </td>

                    <td className="p-4">

                      {row.objective}

                    </td>

                    <td className="p-4">

                      {row.practical}

                    </td>

                    <td className="p-4 font-bold text-orange-300">

                      {row.total}

                    </td>

                  </tr>

                )
              )}

            </tbody>

          </table>

        </div>

      </div>

      {/* ====================================
          CERTIFICATE AND MARKSHEET
      ==================================== */}

      {approvedDocument ? (

        <div className="rounded-3xl border border-emerald-500/30 bg-emerald-500/10 p-6">

          <div className="mb-4 flex items-center gap-3">

            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/20 text-2xl text-emerald-300">

              ✓

            </div>

            <h2 className="text-xl font-bold text-emerald-300">

              Certificate Approved

            </h2>

          </div>

          <p className="text-sm leading-6 text-slate-300">

            Your certificate and marksheet have been
            approved by BNMI administration and are
            available below.

          </p>

          {/* DOCUMENT DETAILS */}

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">

            <div className="rounded-xl bg-slate-900 p-4">

              <p className="text-xs text-slate-400">

                Certificate Number

              </p>

              <p className="mt-2 break-all font-semibold text-white">

                {approvedDocument.number || "-"}

              </p>

            </div>

            <div className="rounded-xl bg-slate-900 p-4">

              <p className="text-xs text-slate-400">

                Marksheet Number

              </p>

              <p className="mt-2 break-all font-semibold text-white">

                {approvedDocument.marksheet || "-"}

              </p>

            </div>

            <div className="rounded-xl bg-slate-900 p-4">

              <p className="text-xs text-slate-400">

                Issue Date

              </p>

              <p className="mt-2 font-semibold text-white">

                {approvedDocument.date || "-"}

              </p>

            </div>

            <div className="rounded-xl bg-slate-900 p-4">

              <p className="text-xs text-slate-400">

                Institute

              </p>

              <p className="mt-2 font-semibold text-white">

                {approvedDocument.institute || "-"}

              </p>

            </div>

          </div>

          {/* DOCUMENT BUTTONS */}

          <div className="mt-6 flex flex-wrap gap-4">

            <Link
              className={primary}

              target="_blank"

              rel="noopener noreferrer"

              href={
                "/student/documents/" +
                approvedDocument.id +
                "?view=certificate"
              }
            >

              View Certificate

            </Link>

            <Link
              className={primary}

              target="_blank"

              rel="noopener noreferrer"

              href={
                "/student/documents/" +
                approvedDocument.id +
                "?view=marksheet"
              }
            >

              View Marksheet

            </Link>

          </div>

        </div>

      ) : failed ? (

        // ====================================
        // FAILED EXAMINATION
        // ====================================

        <div className="rounded-3xl border border-red-500/30 bg-red-500/10 p-6">

          <h2 className="text-xl font-bold text-red-300">

            Examination Not Passed

          </h2>

          <p className="mt-3 text-sm leading-6 text-slate-300">

            The minimum passing percentage is 40%.
            Please contact your institute for an
            examination review or a re-examination.

          </p>

          <p className="mt-3 text-sm text-orange-300">

            Your result will refresh automatically
            if your institute updates your marks.

          </p>

        </div>

      ) : state.approval === "rejected" ? (

        // ====================================
        // APPLICATION REJECTED
        // ====================================

        <div className="rounded-3xl border border-red-500/30 bg-red-500/10 p-6">

          <h2 className="text-xl font-bold text-red-300">

            Application Returned

          </h2>

          <p className="mt-3 text-sm leading-6 text-slate-300">

            Your certificate application has been
            returned by BNMI administration.
            Please contact your institute.

          </p>

        </div>

      ) : state.approval === "pending" ? (

        // ====================================
        // WAITING FOR BNMI APPROVAL
        // ====================================

        <div className="rounded-3xl border border-blue-500/30 bg-blue-500/10 p-6">

          <h2 className="text-xl font-bold text-blue-300">

            Awaiting BNMI Approval

          </h2>

          <p className="mt-3 text-sm leading-6 text-slate-300">

            Your institute has submitted your
            certificate application to BNMI
            administration.

          </p>

          <p className="mt-3 text-sm text-orange-300">

            Your certificate and marksheet will
            appear here after final approval.

          </p>

        </div>

      ) : (

        // ====================================
        // WAITING FOR FRANCHISE APPROVAL
        // ====================================

        <div className="rounded-3xl border border-orange-400/30 bg-orange-500/10 p-6">

          <h2 className="text-xl font-bold text-orange-300">

            Awaiting Institute Approval

          </h2>

          <p className="mt-3 text-sm leading-6 text-slate-300">

            You have successfully passed your
            examination. Your institute must review
            your result and apply for your certificate.

          </p>

          <p className="mt-3 text-sm text-orange-300">

            This page will refresh automatically.

          </p>

        </div>

      )}

      {/* MANUAL REFRESH */}

      <div className="flex justify-center">

        <button
          type="button"

          onClick={() =>
            window.location.reload()
          }

          className="rounded-xl border border-slate-700 bg-slate-800 px-6 py-3 font-semibold text-white transition hover:bg-slate-700"
        >

          Refresh Result

        </button>

      </div>

    </section>

  );
}

// ==========================================
// QUESTION PAPER
// ==========================================

function Paper({
  state,
  update,
}) {

  const [answers, setAnswers] =
    useState(state.answers || {});

  const [page, setPage] =
    useState(0);

  const [clock, setClock] =
    useState(state.now);

  const [message, setMessage] =
    useState("Saved");

  const [busy, setBusy] =
    useState(false);

  const latest =
    useRef(state.answers || {});

  const revision =
    useRef(state.revision);

  const sending =
    useRef(false);

  const closing =
    useRef(false);

  const finished =
    useRef(false);

  const unsaved =
    useRef(false);

  // ========================================
  // REMAINING TIME
  // ========================================

  const seconds = Math.max(
    0,

    Math.ceil(
      (state.due - clock) / 1000
    )
  );

  const count =
    Object.keys(answers).length;

  // ========================================
  // SAVE OR SUBMIT ANSWERS
  // ========================================

  async function sync() {

    if (
      sending.current ||
      finished.current
    ) {
      return;
    }

    sending.current = true;

    try {

      while (true) {

        const snapshot =
          latest.current;

        const final =
          closing.current;

        setMessage(
          final
            ? "Submitting..."
            : "Saving..."
        );

        const result = await request(

          final
            ? "submit"
            : "save",

          {
            token: state.token,

            index: 0,

            answers: snapshot,

            revision: revision.current,
          }
        );

        // ==================================
        // EXAMINATION SUBMITTED
        // ==================================

        if (result.done) {

          finished.current = true;

          unsaved.current = false;

          update(result);

          return;
        }

        // ==================================
        // VERIFY SAVE RESPONSE
        // ==================================

        if (!result.saved) {

          throw new Error(
            "The server did not confirm your answers."
          );
        }

        revision.current =
          result.revision;

        // ==================================
        // ALL ANSWERS SAVED
        // ==================================

        if (
          snapshot === latest.current &&
          !closing.current
        ) {

          unsaved.current = false;

          setMessage("Saved");

          break;
        }
      }

    } catch (error) {

      unsaved.current = true;

      setMessage(
        "Not confirmed. " +
        (
          error.message ||
          "Please retry saving."
        )
      );

      closing.current = false;

      setBusy(false);

    } finally {

      sending.current = false;
    }
  }

  // ========================================
  // EXAMINATION TIMER
  // ========================================

  useEffect(() => {

    const start = Date.now();

    const interval = setInterval(() => {

      setClock(
        state.now +
        Date.now() -
        start
      );

    }, 500);

    // ======================================
    // INTERNET RECONNECTED
    // ======================================

    const resume = () => {

      if (
        !sending.current &&
        !finished.current &&
        unsaved.current
      ) {

        sync();
      }
    };

    // ======================================
    // PROTECT UNSAVED ANSWERS
    // ======================================

    const warn = (event) => {

      if (
        !finished.current &&
        (
          sending.current ||
          unsaved.current
        )
      ) {

        event.preventDefault();

        event.returnValue = "";
      }
    };

    window.addEventListener(
      "online",
      resume
    );

    window.addEventListener(
      "beforeunload",
      warn
    );

    return () => {

      clearInterval(interval);

      window.removeEventListener(
        "online",
        resume
      );

      window.removeEventListener(
        "beforeunload",
        warn
      );
    };

  }, [state]);

  // ========================================
  // AUTOMATIC EXAM SUBMISSION
  // ========================================

  useEffect(() => {

    if (seconds > 0) return;

    function expire() {

      if (finished.current) return;

      closing.current = true;

      setBusy(true);

      sync();
    }

    expire();

    const timer = setInterval(
      expire,
      8000
    );

    return () => {
      clearInterval(timer);
    };

  }, [seconds === 0]);

  // ========================================
  // SELECT ANSWER
  // ========================================

  function selectAnswer(
    questionIndex,
    optionIndex
  ) {

    if (
      busy ||
      seconds <= 0 ||
      closing.current ||
      finished.current
    ) {
      return;
    }

    latest.current = {

      ...latest.current,

      [questionIndex]: optionIndex,
    };

    unsaved.current = true;

    setAnswers(latest.current);

    sync();
  }

  // ========================================
  // CHANGE QUESTION PAGE
  // ========================================

  function changePage(number) {

    setPage(number);

    document
      .getElementById("exam-progress")
      ?.scrollIntoView({

        behavior: "smooth",
      });
  }

  // ========================================
  // MANUAL EXAM SUBMISSION
  // ========================================

  function submitExam() {

    if (
      busy ||
      closing.current ||
      finished.current ||
      seconds <= 0
    ) {
      return;
    }

    const remaining =
      100 - count;

    const confirmed = window.confirm(

      "You have answered " +

      count +

      " out of 100 questions.\n\n" +

      remaining +

      " questions remain unanswered.\n\n" +

      "Do you want to submit your examination permanently?"
    );

    if (!confirmed) return;

    closing.current = true;

    setBusy(true);

    sync();
  }

  // ========================================
  // QUESTION PAPER USER INTERFACE
  // ========================================

  return (

    <>

      {/* ====================================
          TIMER AND PROGRESS
      ==================================== */}

      <div
        id="exam-progress"

        className="sticky top-0 z-10 rounded-2xl bg-slate-800 p-5 shadow-xl"
      >

        <div className="flex flex-wrap items-center justify-between gap-3">

          <strong>

            {count} / 100 answered

          </strong>

          <span
            role="status"

            className="text-sm text-orange-200"
          >

            {message}

          </span>

          <strong
            className={

              seconds <= 300

                ? "animate-pulse text-2xl text-red-400"

                : "text-2xl text-orange-300"

            }
          >

            {String(
              Math.floor(seconds / 60)
            ).padStart(2, "0")}

            :

            {String(
              seconds % 60
            ).padStart(2, "0")}

          </strong>

        </div>

        {/* PROGRESS BAR */}

        <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-700">

          <div
            className="h-full rounded-full bg-orange-400 transition-all duration-300"

            style={{
              width: count + "%",
            }}
          />

        </div>

      </div>

      {/* ====================================
          NETWORK ERROR AND RETRY
      ==================================== */}

      {message.startsWith(
        "Not confirmed"
      ) && (

        <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-5">

          <p className="mb-4 text-sm text-red-300">

            Your latest answers or submission
            could not be confirmed. Please keep
            this page open and retry.

          </p>

          <button
            type="button"

            className={primary}

            disabled={busy}

            onClick={() => {

              if (seconds <= 0) {

                closing.current = true;

                setBusy(true);
              }

              sync();
            }}
          >

            {seconds > 0

              ? "Retry Save"

              : "Retry Submission"}

          </button>

        </div>

      )}

      {/* ====================================
          QUESTION NAVIGATION
      ==================================== */}

      <nav className="flex flex-wrap gap-2">

        {Array.from(
          {
            length: 10,
          },

          (_, index) => {

            const start =
              index * 10;

            const answeredInPage =
              Array.from(
                {
                  length: 10,
                },

                (_, i) =>
                  answers[start + i]
              ).filter(
                (answer) =>
                  answer !== undefined
              ).length;

            const completed =
              answeredInPage === 10;

            return (

              <button
                type="button"

                key={index}

                className={

                  "rounded-lg px-3 py-2 text-sm font-medium transition-all " +

                  (
                    page === index

                      ? "bg-orange-400 text-black"

                      : completed

                        ? "bg-emerald-700 text-white"

                        : "bg-slate-800 hover:bg-slate-700"
                  )

                }

                onClick={() =>
                  changePage(index)
                }
              >

                {index * 10 + 1}–{index * 10 + 10}

              </button>

            );
          }
        )}

      </nav>

      {/* ====================================
          QUESTION LIST
      ==================================== */}

      {state.questions

        .slice(
          page * 10,
          page * 10 + 10
        )

        .map(
          (
            { text, options },
            localIndex
          ) => {

            const index =
              page * 10 + localIndex;

            return (

              <fieldset
                key={index}

                disabled={
                  busy ||
                  !seconds
                }

                className="rounded-3xl border border-slate-800 bg-slate-900 p-5 shadow-lg"
              >

                {/* QUESTION */}

                <h2 className="mb-5 text-lg font-semibold">

                  <span className="mr-2 text-orange-400">

                    {index + 1}.

                  </span>

                  {text}

                </h2>

                {/* OPTIONS */}

                <div className="grid gap-3 sm:grid-cols-2">

                  {options.map(
                    (option, optionIndex) => {

                      const selected =
                        answers[index] ===
                        optionIndex;

                      return (

                        <button
                          type="button"

                          key={optionIndex}

                          aria-pressed={selected}

                          className={

                            "rounded-xl border p-4 text-left transition-all duration-200 " +

                            (
                              selected

                                ? "border-orange-400 bg-orange-400/15 text-orange-200"

                                : "border-slate-700 hover:border-orange-300"
                            )

                          }

                          onClick={() =>

                            selectAnswer(
                              index,
                              optionIndex
                            )
                          }
                        >

                          <span className="mr-2 font-bold">

                            {String.fromCharCode(
                              65 + optionIndex
                            )}.

                          </span>

                          {option}

                        </button>

                      );
                    }
                  )}

                </div>

              </fieldset>

            );
          }
        )}

      {/* ====================================
          BOTTOM NAVIGATION
      ==================================== */}

      <div className="flex flex-wrap items-center justify-between gap-4 pb-10">

        {/* PREVIOUS */}

        <button
          type="button"

          disabled={!page}

          className="rounded-xl bg-slate-800 px-5 py-3 disabled:opacity-30"

          onClick={() =>
            changePage(page - 1)
          }
        >

          Previous

        </button>

        {/* NEXT */}

        {page < 9 && (

          <button
            type="button"

            className={primary}

            onClick={() =>
              changePage(page + 1)
            }
          >

            Next 10 Questions

          </button>

        )}

        {/* SUBMIT */}

        <button
          type="button"

          className="rounded-xl bg-emerald-500 px-6 py-3 font-bold text-white transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"

          disabled={
            busy ||
            !seconds
          }

          onClick={submitExam}
        >

          {busy

            ? "Submitting..."

            : "Submit Exam"}

        </button>

      </div>

    </>

  );
}