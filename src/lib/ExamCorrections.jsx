"use client";

import {
  useState,
} from "react";

import {
  staff,
} from "@/lib/exam-client";

// ==========================================
// FRANCHISE CORRECTION REQUEST
// ==========================================

export function RequestCorrection({
  student,
  result,
}) {

  const [message, setMessage] =
    useState("");

  const [busy, setBusy] =
    useState(false);

  const [sent, setSent] =
    useState(false);

  const [marks, setMarks] =
    useState("");

  const total = Number(marks);

  const valid =
    marks !== "" &&
    Number.isInteger(total) &&
    total >= 40 &&
    total <= 100 &&
    total !== Number(result.percentage);

  // ========================================
  // SUBMIT REQUEST
  // ========================================

  async function send(event) {

    event.preventDefault();

    if (busy || sent) return;

    setMessage("");

    const data = new FormData(
      event.currentTarget
    );

    const reason = String(
      data.get("reason") || ""
    ).trim();

    if (!valid) {

      setMessage(
        "Enter different whole-number marks between 40 and 100."
      );

      return;
    }

    if (reason.length < 5) {

      setMessage(
        "Please provide a correction reason."
      );

      return;
    }

    const confirmed = window.confirm(

      "REQUEST MARKS CORRECTION\n\n" +

      `Student: ${student.studentName}\n\n` +

      `Course: ${student.courseName}\n\n` +

      `Current Marks: ${result.percentage}/100\n` +

      `Proposed Marks: ${total}/100\n\n` +

      `Objective: ${Math.floor(total / 2)}/50\n` +

      `Practical: ${Math.ceil(total / 2)}/50\n\n` +

      `Reason: ${reason}\n\n` +

      "These marks will apply to every subject after BNMI admin approval.\n\n" +

      "Send this request?"
    );

    if (!confirmed) return;

    setBusy(true);

    try {

      const response = await staff(
        "requestCorrection",

        {
          id: student.$id,

          updated: result.$updatedAt,

          total,

          reason,
        }
      );

      if (response.status !== "pending") {

        throw new Error(
          "Correction request was not confirmed."
        );
      }

      setSent(true);

      setMessage(
        "Correction request sent to BNMI administration."
      );

    } catch (error) {

      setMessage(
        error.message ||
        "Unable to submit correction request."
      );

    } finally {

      setBusy(false);
    }
  }

  // ========================================
  // REQUEST SUBMITTED
  // ========================================

  if (sent) {

    return (

      <div className="mt-3 w-48 rounded-xl border border-blue-500/30 bg-blue-500/10 p-3">

        <p className="font-semibold text-blue-400">

          Correction Requested

        </p>

        <p className="mt-2 text-xs text-gray-300">

          Awaiting BNMI approval

        </p>

      </div>

    );
  }

  // ========================================
  // CORRECTION FORM
  // ========================================

  return (

    <details className="mt-3 w-56 text-left">

      <summary
        className="
          cursor-pointer
          list-none
          rounded-lg
          bg-orange-500
          px-4
          py-3
          text-center
          text-sm
          font-semibold
          text-black
          hover:bg-orange-400
        "
      >

        Request Correction

      </summary>

      <form
        onSubmit={send}

        className="
          mt-3
          space-y-4
          rounded-xl
          border
          border-gray-700
          bg-gray-900
          p-4
          text-sm
        "
      >

        <h3 className="font-bold text-white">

          Marks Correction

        </h3>

        <div className="rounded-lg bg-gray-800 p-3">

          <p className="text-xs text-gray-400">

            Current Marks

          </p>

          <p className="mt-1 text-xl font-bold text-green-400">

            {result.percentage}/100

          </p>

        </div>

        <label className="block text-white">

          Proposed Marks

          <input
            type="number"

            name="total"

            min="40"

            max="100"

            step="1"

            required

            disabled={busy}

            value={marks}

            onChange={(event) =>
              setMarks(event.target.value)
            }

            placeholder="40 to 100"

            className="
              mt-2
              w-full
              rounded-lg
              border
              border-gray-600
              bg-gray-800
              p-3
              text-white
              outline-none
              focus:border-orange-500
            "
          />

        </label>

        {/* MARKS PREVIEW */}

        {valid && (

          <div className="space-y-2 rounded-lg bg-gray-800 p-3">

            <div className="flex justify-between">

              <span className="text-gray-400">
                Objective
              </span>

              <strong className="text-blue-400">
                {Math.floor(total / 2)}/50
              </strong>

            </div>

            <div className="flex justify-between">

              <span className="text-gray-400">
                Practical
              </span>

              <strong className="text-purple-400">
                {Math.ceil(total / 2)}/50
              </strong>

            </div>

            <div className="flex justify-between">

              <span className="text-gray-400">
                Total
              </span>

              <strong className="text-green-400">
                {total}/100
              </strong>

            </div>

          </div>

        )}

        <label className="block text-white">

          Reason for Correction

          <textarea
            name="reason"

            required

            minLength={5}

            maxLength={500}

            rows={4}

            disabled={busy}

            placeholder="Explain the correction"

            className="
              mt-2
              w-full
              resize-none
              rounded-lg
              border
              border-gray-600
              bg-gray-800
              p-3
              text-white
              outline-none
              focus:border-orange-500
            "
          />

        </label>

        <p className="text-xs leading-5 text-orange-300">

          Existing marks remain unchanged until
          BNMI admin approves your request.

        </p>

        <button
          type="submit"

          disabled={busy || !valid}

          className="
            w-full
            rounded-lg
            bg-blue-600
            p-3
            font-semibold
            text-white
            hover:bg-blue-700
            disabled:opacity-50
          "
        >

          {busy
            ? "Submitting..."
            : "Send to BNMI"}

        </button>

        {message && (

          <p
            role="status"
            className="text-xs text-orange-300"
          >

            {message}

          </p>

        )}

      </form>

    </details>

  );
}

// ==========================================
// BNMI ADMIN CORRECTION APPROVAL PANEL
// ==========================================

export function CorrectionPanel() {

  const [items, setItems] =
    useState(null);

  const [busy, setBusy] =
    useState(false);

  const [message, setMessage] =
    useState("");

  // ========================================
  // LOAD / APPROVE / REJECT
  // ========================================

  async function refresh(item, approve) {

    if (busy) return;

    if (item) {

      const confirmed = window.confirm(

        `${approve ? "APPROVE" : "REJECT"} MARKS CORRECTION\n\n` +

        `Student: ${item.name}\n\n` +

        `Course: ${item.course}\n\n` +

        `Certificate: ${item.number}\n\n` +

        `Original Marks: ${item.original}/100\n` +

        `Current Marks: ${item.before}/100\n` +

        `Proposed Marks: ${item.total}/100\n\n` +

        `Reason: ${item.reason}\n\n` +

        (
          approve

            ? "The approved certificate and marksheet will be updated."

            : "The existing certificate and marks will remain unchanged."
        )
      );

      if (!confirmed) return;
    }

    setBusy(true);

    setMessage("");

    let saved = false;

    try {

      // ====================================
      // ADMIN DECISION
      // ====================================

      if (item) {

        await staff(
          "correctionDecision",

          {
            id: item.id,

            requestId: item.requestId,

            approve,
          }
        );

        saved = true;

        setMessage(

          approve

            ? "Correction approved successfully. Refresh certificate data to see the updated marks."

            : "Correction request rejected."
        );
      }

      // ====================================
      // LOAD ALL PENDING REQUESTS
      // ====================================

      let cursor = null;

      const rows = [];

      do {

        const page = await staff(
          "correctionList",

          {
            cursor,
          }
        );

        rows.push(...page.items);

        cursor = page.next;

      } while (cursor);

      setItems(rows);

    } catch (error) {

      setMessage(

        (
          saved
            ? "Decision saved. Reload the correction list. "
            : ""
        ) +

        (
          error.message ||
          "Unable to process correction request."
        )
      );

    } finally {

      setBusy(false);
    }
  }

  // ========================================
  // ADMIN PANEL UI
  // ========================================

  return (

    <section className="my-6 rounded-2xl border border-orange-200 bg-white p-5 text-gray-900 shadow-sm">

      <div className="flex flex-wrap items-center justify-between gap-4">

        <div>

          <h2 className="text-xl font-bold text-gray-900">

            Marks Correction Requests

          </h2>

          <p className="mt-1 text-sm text-gray-500">

            Review corrections requested for
            previously approved certificates.

          </p>

        </div>

        <button
          type="button"

          disabled={busy}

          onClick={() => refresh()}

          className="
            rounded-xl
            bg-orange-500
            px-5
            py-3
            font-semibold
            text-white
            hover:bg-orange-600
            disabled:opacity-50
          "
        >

          {busy

            ? "Please wait..."

            : "Load Correction Requests"}

        </button>

      </div>

      {/* STATUS MESSAGE */}

      {message && (

        <div
          role="status"

          className="mt-4 rounded-xl bg-blue-50 p-4 text-sm text-blue-700"
        >

          {message}

        </div>

      )}

      {/* NO REQUESTS */}

      {items?.length === 0 && (

        <p className="mt-5 rounded-xl bg-gray-50 p-5 text-center text-gray-500">

          No pending correction requests.

        </p>

      )}

      {/* REQUEST COUNT */}

      {items?.length > 0 && (

        <p className="mt-5 font-semibold text-orange-600">

          Pending Requests: {items.length}

        </p>

      )}

      {/* REQUEST LIST */}

      {items?.map((item) => (

        <article
          key={item.requestId}

          className="
            mt-5
            rounded-2xl
            border
            border-gray-200
            bg-gray-50
            p-5
          "
        >

          <h3 className="text-lg font-bold text-gray-900">

            {item.name}

          </h3>

          <p className="mt-1 text-sm text-gray-600">

            {item.course}

          </p>

          <p className="mt-2 text-sm font-semibold text-blue-600">

            {item.institute}

          </p>

          <p className="mt-2 text-sm text-gray-600">

            Certificate No. {item.number}

          </p>

          <p className="mt-1 text-xs text-gray-500">

            Requested on{" "}

            {new Date(
              item.at
            ).toLocaleString("en-IN")}

          </p>

          {/* MARKS COMPARISON */}

          <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">

            <div className="rounded-xl border border-gray-200 bg-white p-4">

              <p className="text-sm text-gray-500">

                Original Exam Score

              </p>

              <p className="mt-2 text-2xl font-bold text-gray-800">

                {item.original}/100

              </p>

            </div>

            <div className="rounded-xl border border-blue-200 bg-blue-50 p-4">

              <p className="text-sm text-blue-600">

                Current Marks

              </p>

              <p className="mt-2 text-2xl font-bold text-blue-700">

                {item.before}/100

              </p>

            </div>

            <div className="rounded-xl border border-green-200 bg-green-50 p-4">

              <p className="text-sm text-green-600">

                Proposed Marks

              </p>

              <p className="mt-2 text-2xl font-bold text-green-700">

                {item.total}/100

              </p>

            </div>

          </div>

          {/* SUBJECT MARKS */}

          <div className="mt-4 flex flex-wrap gap-5 text-sm font-semibold">

            <span>

              Objective: {Math.floor(item.total / 2)}/50

            </span>

            <span>

              Practical: {Math.ceil(item.total / 2)}/50

            </span>

          </div>

          {/* REASON */}

          <div className="mt-4 rounded-xl border border-orange-200 bg-orange-50 p-4">

            <p className="font-semibold text-orange-700">

              Reason for Correction

            </p>

            <p className="mt-2 break-words text-sm text-gray-700">

              {item.reason}

            </p>

          </div>

          {/* ADMIN ACTIONS */}

          <div className="mt-5 flex flex-wrap gap-3">

            <button
              type="button"

              disabled={busy}

              onClick={() =>
                refresh(item, true)
              }

              className="
                rounded-xl
                bg-green-600
                px-6
                py-3
                font-semibold
                text-white
                hover:bg-green-700
                disabled:opacity-50
              "
            >

              Approve Correction

            </button>

            <button
              type="button"

              disabled={busy}

              onClick={() =>
                refresh(item, false)
              }

              className="
                rounded-xl
                bg-red-600
                px-6
                py-3
                font-semibold
                text-white
                hover:bg-red-700
                disabled:opacity-50
              "
            >

              Reject Request

            </button>

          </div>

        </article>

      ))}

    </section>

  );
}