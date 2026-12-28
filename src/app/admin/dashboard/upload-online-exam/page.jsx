"use client";

import {
  useState,
  useEffect,
} from "react";

import * as XLSX from "xlsx";

import {
  staff,
} from "@/lib/exam-client";

import {
  validate,
  types,
} from "@/lib/exam-rules.mjs";

import Semester from "./Semester";

// ==========================================
// ADMIN QUESTION UPLOAD
// ==========================================

export default function UploadOnlineExam() {
  const [
    courseType,
    setCourseType,
  ] = useState("single");

  const [
    options,
    setOptions,
  ] = useState([]);

  const [
    message,
    setMessage,
  ] = useState("");

  const [
    busy,
    setBusy,
  ] = useState(false);

  useEffect(() => {
    staff("catalog")
      .then((result) => {
        setOptions(
          result.options
        );
      })
      .catch((error) => {
        setMessage(
          error.message
        );
      });
  }, []);

  return (
    <main className="min-h-screen bg-slate-950 p-6 text-white">
      <section className="mx-auto max-w-5xl space-y-6">

        <div className="rounded-3xl bg-gradient-to-r from-orange-500 to-orange-700 p-8">

          <h1 className="text-3xl font-bold">
            Online Examination
          </h1>

          <p className="mt-2 text-orange-100">
            Upload and manage course
            question papers.
          </p>

        </div>

        <div className="rounded-2xl bg-slate-900 p-5">

          <label className="mb-3 block font-semibold">
            Course Type
          </label>

          <select
            className="w-full rounded-xl bg-slate-800 p-4 capitalize"
            value={courseType}
            disabled={busy}
            onChange={(event) =>
              setCourseType(
                event.target.value
              )
            }
          >
            {[
              ...types,
              "semester",
            ].map((type) => (
              <option
                key={type}
                value={type}
              >
                {type.toUpperCase()}
              </option>
            ))}
          </select>

        </div>

        {message && (
          <p
            role="alert"
            className="rounded-xl bg-red-500/15 p-4 text-red-300"
          >
            {message}
          </p>
        )}

        {courseType === "semester" ? (
          <Semester />
        ) : (
          <Paper
            key={courseType}
            type={courseType}
            options={options.filter(
              (item) =>
                item.courseType ===
                courseType
            )}
            busy={busy}
            setBusy={setBusy}
          />
        )}

      </section>
    </main>
  );
}

// ==========================================
// QUESTION PAPER MANAGEMENT
// ==========================================

function Paper({
  type,
  options,
  busy,
  setBusy,
}) {
  const [
    courseName,
    setCourseName,
  ] = useState("");

  const [
    version,
    setVersion,
  ] = useState("");

  const [
    rows,
    setRows,
  ] = useState([]);

  const [
    message,
    setMessage,
  ] = useState("");

  const fields = {
    courseType: type,
    courseName,
    version,
  };

  const button =
    "rounded-xl bg-orange-400 px-5 py-3 font-semibold text-black transition-all hover:bg-orange-300 disabled:opacity-50";

  // ========================================
  // CLEAR FORM
  // ========================================

  function clear() {
    setRows([]);

    setVersion("");

    setMessage("");
  }

  // ========================================
  // HANDLE REQUEST
  // ========================================

  async function run(callback) {
    setBusy(true);

    setMessage("");

    try {
      await callback();
    } catch (error) {
      setMessage(
        error.message
      );
    } finally {
      setBusy(false);
    }
  }

  // ========================================
  // DOWNLOAD EXCEL
  // ========================================

  function downloadExcel() {
    const workbook =
      XLSX.utils.book_new();

    const example = [
      {
        Question:
          "Which device is used for typing?",

        Option1: "Mouse",

        Option2: "Keyboard",

        Option3: "Monitor",

        Option4: "Printer",

        Correct: "Keyboard",
      },
    ];

    const sheet =
      XLSX.utils.json_to_sheet(
        rows.length
          ? rows
          : example
      );

    sheet["!cols"] = [
      { wch: 60 },
      { wch: 25 },
      { wch: 25 },
      { wch: 25 },
      { wch: 25 },
      { wch: 25 },
    ];

    XLSX.utils.book_append_sheet(
      workbook,

      sheet,

      "Questions"
    );

    XLSX.writeFile(
      workbook,

      "BNMI-Question-Paper.xlsx"
    );
  }

  // ========================================
  // LOAD EXISTING PAPER
  // ========================================

  function loadPaper() {
    run(async () => {
      const { paper } =
        await staff(
          "inspect",

          fields
        );

      clear();

      if (!paper) {
        setMessage(
          "No published paper found."
        );

        return;
      }

      setVersion(
        paper.version
      );

      const questions =
        paper.questions.map(
          (question) => ({
            Question:
              question.text,

            Option1:
              question.options[0],

            Option2:
              question.options[1],

            Option3:
              question.options[2],

            Option4:
              question.options[3],

            Correct:
              question.options[
                question.answer
              ],
          })
        );

      setRows(questions);

      setMessage(
        "Published paper loaded. Download it to edit and upload the replacement."
      );
    });
  }

  // ========================================
  // IMPORT EXCEL
  // ========================================

  function importExcel(event) {
    const file =
      event.target.files[0];

    event.target.value = "";

    if (!file) return;

    run(async () => {
      setRows([]);

      if (
        file.size > 3000000
      ) {
        throw new Error(
          "Maximum Excel file size is 3 MB."
        );
      }

      const data =
        await file.arrayBuffer();

      const workbook =
        XLSX.read(data);

      const sheet =
        workbook.Sheets[
          workbook.SheetNames[0]
        ];

      const questions =
        XLSX.utils.sheet_to_json(
          sheet,

          {
            raw: false,
          }
        );

      validate(questions);

      setRows(questions);

      setMessage(
        "100 questions validated successfully."
      );
    });
  }

  // ========================================
  // PUBLISH QUESTION PAPER
  // ========================================

  function publishPaper() {
    const confirmed =
      window.confirm(
        "Publish this examination paper for " +
          courseName +
          "?"
      );

    if (!confirmed) return;

    run(async () => {
      const result =
        await staff(
          "publish",

          {
            ...fields,

            rows,
          }
        );

      setVersion(
        result.version
      );

      setMessage(
        "Question paper published successfully. Existing assigned examinations remain unchanged."
      );
    });
  }

  // ========================================
  // WITHDRAW QUESTION PAPER
  // ========================================

  function withdrawPaper() {
    const confirmed =
      window.confirm(
        "Withdraw this paper for new examinations?"
      );

    if (!confirmed) return;

    run(async () => {
      await staff(
        "retire",

        fields
      );

      clear();

      setMessage(
        "Question paper withdrawn."
      );
    });
  }

  return (
    <fieldset
      disabled={busy}
      className="space-y-6"
    >

      {/* COURSE */}

      <div className="rounded-2xl bg-slate-900 p-6">

        <label className="mb-3 block font-semibold">
          Course Name
        </label>

        <input
          className="w-full rounded-xl border border-slate-700 bg-slate-800 p-4 outline-none focus:border-orange-400"
          placeholder="Select or enter course name"
          list="exam-courses"
          value={courseName}
          onChange={(event) => {
            setCourseName(
              event.target.value
            );

            clear();
          }}
        />

        <datalist id="exam-courses">

          {[
            ...new Set(
              options.map(
                (item) =>
                  item.courseName
              )
            ),
          ].map((name) => (
            <option
              key={name}
              value={name}
            />
          ))}

        </datalist>

        <p className="mt-3 text-sm text-slate-400">
          Select a course or enter its
          exact admission name.
        </p>
      </div>

      {/* PAPER ACTIONS */}

      <div className="flex flex-wrap gap-3">

        <button
          className={button}
          disabled={!courseName}
          onClick={loadPaper}
        >
          Load Published Paper
        </button>

        <button
          className={button}
          onClick={downloadExcel}
        >
          {rows.length
            ? "Export Excel"
            : "Download Excel Example"}
        </button>

        {version && (
          <button
            className="rounded-xl bg-red-600 px-5 py-3 font-semibold"
            onClick={withdrawPaper}
          >
            Withdraw Paper
          </button>
        )}

      </div>

      {/* EXCEL FORMAT */}

      <div className="rounded-2xl bg-slate-900 p-6">

        <h2 className="mb-4 text-xl font-bold">
          Required Excel Columns
        </h2>

        <div className="flex flex-wrap gap-3">

          {[
            "Question",
            "Option1",
            "Option2",
            "Option3",
            "Option4",
            "Correct",
          ].map((column) => (
            <span
              key={column}
              className="rounded-lg bg-slate-800 px-4 py-2 text-orange-300"
            >
              {column}
            </span>
          ))}

        </div>

        <p className="mt-5 text-sm text-slate-300">
          Exactly 100 unique questions
          are required. The Correct column
          must contain the complete correct
          option text.
        </p>

      </div>

      {/* FILE UPLOAD */}

      <div className="rounded-3xl border-2 border-dashed border-slate-700 bg-slate-900 p-8 text-center">

        <h2 className="mb-4 text-xl font-bold">
          Upload Question Paper
        </h2>

        <input
          type="file"
          accept=".xlsx,.xls"
          onChange={importExcel}
          className="w-full rounded-xl bg-slate-800 p-4"
        />

      </div>

      {/* STATUS */}

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-slate-900 p-5">

        <div>
          <p className="text-sm text-slate-400">
            Total Questions
          </p>

          <h2 className="text-3xl font-bold text-orange-400">
            {rows.length} / 100
          </h2>
        </div>

        <button
          className={button}
          disabled={
            !courseName ||
            rows.length !== 100
          }
          onClick={publishPaper}
        >
          {busy
            ? "Processing..."
            : version
              ? "Replace Question Paper"
              : "Publish Question Paper"}
        </button>

      </div>

      {message && (
        <p
          role="status"
          className="rounded-xl bg-slate-800 p-5 text-orange-200"
        >
          {message}
        </p>
      )}

      {/* QUESTION PREVIEW */}

      {rows.map(
        (row, index) => (
          <div
            key={index}
            className="rounded-2xl border border-slate-800 bg-slate-900 p-5"
          >
            <h3 className="mb-4 font-semibold">
              {index + 1}.{" "}
              {row.Question}
            </h3>

            <div className="grid gap-3 sm:grid-cols-2">

              {[
                row.Option1,
                row.Option2,
                row.Option3,
                row.Option4,
              ].map(
                (option, optionIndex) => (
                  <div
                    key={optionIndex}
                    className={
                      String(option)
                        .trim()
                        .toLowerCase() ===
                      String(row.Correct)
                        .trim()
                        .toLowerCase()
                        ? "rounded-lg bg-emerald-500/20 p-3 text-emerald-300"
                        : "rounded-lg bg-slate-800 p-3"
                    }
                  >
                    {option}
                  </div>
                )
              )}

            </div>

            <p className="mt-4 text-emerald-300">
              Correct Answer —{" "}
              {row.Correct}
            </p>
          </div>
        )
      )}

    </fieldset>
  );
}