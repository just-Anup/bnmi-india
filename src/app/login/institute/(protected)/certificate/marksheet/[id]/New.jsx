"use client";

import { useEffect, useRef, useState } from "react";
import {
  usePrintSource,
} from "@/lib/bnmi-designs/PrintSource";
import { Query } from "appwrite";
import * as htmlToImage from "html-to-image";
import QRCode from "qrcode";


// ======================================================
// CONFIGURATION
// ======================================================

const DB =
  process.env.NEXT_PUBLIC_APPWRITE_DATABASE_ID;

const BG =
  "/bnmi-designs/new/single-marksheet.jpeg";

const ADMIN = "bnmiindia123@gmail.com";

const W = 900;
const H = 1273;


// ======================================================
// DATE OF BIRTH FORMAT
// ======================================================

function dateOfBirth(value) {
  const text = String(value || "").trim();

  const iso = text.match(
    /^(\d{4})-(\d{2})-(\d{2})/
  );

  if (iso) {
    return [
      iso[3],
      iso[2],
      iso[1],
    ].join(".");
  }

  return text.replace(/[-/]/g, ".");
}


// ======================================================
// GRADE CALCULATION
// ======================================================

function gradeFor(n) {
  if (n >= 85) return "A+";
  if (n >= 70) return "A";
  if (n >= 55) return "B";
  if (n >= 40) return "C";

  return "F";
}


// ======================================================
// CALCULATE THEORY, PRACTICAL AND TOTAL
// ======================================================

function scores(rows) {
  let theory = 0;
  let practical = 0;
  let total = 0;

  for (const row of rows) {
    const a = Number(
      row.objective ??
      row.theory ??
      0
    );

    const b = Number(
      row.practical ?? 0
    );

    theory += a;

    practical += b;

    total += Number(
      row.total ?? (a + b)
    );
  }

  return [
    theory,
    practical,
    total,
  ].map(
    (n) => Math.round(n * 100) / 100
  );
}


// ======================================================
// IMAGE TO BASE64
// ======================================================

async function imageData(src) {
  if (src.startsWith("data:")) {
    return src;
  }

  const url = new URL(
    src,
    window.location.origin
  );

  const path =
    url.origin === window.location.origin
      ? url.href
      : "/api/logo-proxy?url=" +
        encodeURIComponent(url.href);

  const res = await fetch(path);

  if (!res.ok) {
    throw new Error(
      "Image request failed (" +
      res.status +
      ")"
    );
  }

  const blob = await res.blob();

  if (!blob.type.startsWith("image/")) {
    throw new Error("Invalid image");
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      resolve(reader.result);
    };

    reader.onerror = () => {
      reject(
        new Error("Cannot read image")
      );
    };

    reader.readAsDataURL(blob);
  });
}


// ======================================================
// MAIN MARKSHEET COMPONENT
// ======================================================

export default function PrintMarksheet({
  approvedRecord: cert,
}) {

  const {
  databases,
  account,
} = usePrintSource();
  const sheet = useRef(null);

  const [data, setData] = useState(null);

  const [error, setError] = useState("");

  const [admin, setAdmin] = useState(false);

  const [draft, setDraft] = useState(null);

  const [busy, setBusy] = useState(false);


  // ====================================================
  // CHECK ADMIN LOGIN
  // ====================================================

  useEffect(() => {
    let active = true;

    account
      .get()
      .then((user) => {
        if (active) {
          setAdmin(
            user.email === ADMIN
          );
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);


  // ====================================================
  // LOAD MARKSHEET INFORMATION
  // ====================================================

  useEffect(() => {
    let active = true;

    async function load() {
      setError("");

      setData(null);

      setDraft(null);


      // ================================================
      // CHECK APPROVED CERTIFICATE
      // ================================================

      if (
        !cert?.studentId ||
        cert.status !== "approved"
      ) {
        throw new Error(
          "Approved certificate required."
        );
      }

      const id = cert.studentId;


      // ================================================
      // STUDENT ADMISSION
      // ================================================

      const admission =
        await databases.getDocument(
          DB,

          "student_admissions",

          id
        );


      // ================================================
      // FRANCHISE DETAILS
      // ================================================

      const email =
        cert.franchiseEmail ||
        admission.franchiseEmail;

      let f = {};

      if (email) {
        try {
          const res =
            await databases.listDocuments(
              DB,

              "franchise_approved",

              [
                Query.equal(
                  "email",
                  email
                ),

                Query.limit(1),
              ]
            );

          f = res.documents[0] || {};

        } catch (err) {
          console.warn(
            "Using saved franchise details",
            err
          );
        }
      }


      // ================================================
      // FETCH EXAM RESULT
      // ================================================

      const res =
        await databases.listDocuments(
          DB,

          "exam_results",

          [
            Query.equal(
              "studentId",
              id
            ),

            Query.orderDesc("$createdAt"),

            Query.limit(1),
          ]
        );

      const exam = res.documents[0];

      if (!exam) {
        throw new Error(
          "Exam result not found."
        );
      }


      // ================================================
      // PARSE MARKS ARRAY
      // ================================================

      const rows =
        typeof exam.marksArray === "string"
          ? JSON.parse(exam.marksArray)
          : exam.marksArray;

      if (
        !Array.isArray(rows) ||
        !rows.length
      ) {
        throw new Error(
          "No marks found."
        );
      }


      // ================================================
      // CALCULATE MARKS
      // ================================================

      const [a, b, total] = scores(rows);

      if (
        ![a, b, total].every(Number.isFinite) ||
        total < 0 ||
        total > 100
      ) {
        throw new Error(
          "Check the single-course marks. Maximum total is 100."
        );
      }


      // ================================================
      // GENERATE QR CODE
      // ================================================

      const qr = await QRCode.toDataURL(
        cert.verifyUrl ||
          "https://www.bnmiindia.org/beauty-verification/" +
            id,

        {
          width: 500,

          margin: 4,

          errorCorrectionLevel: "M",

          color: {
            dark: "#000000",

            light: "#ffffff",
          },
        }
      );


      // ================================================
      // FINAL MARKSHEET DATA
      // ================================================

      if (active) {
        setData({
          exam,

          rows,

          qr,

          id,


          // STUDENT NAME

          name:
            cert.studentName ||
            admission.studentName ||
            "",


          // FATHER NAME

          father:
            cert.fatherName ||
            admission.fatherName ||
            "",


          // MOTHER NAME

          mother:
            cert.motherName ||
            admission.motherName ||
            "",


          // COURSE NAME

          course:
            cert.course ||
            admission.courseName ||
            "",


          // INSTITUTE NAME

          institute:
            cert.instituteName ||
            admission.instituteName ||
            f.instituteName ||
            "",


          // CITY

          city:
            f.city ||
            cert.city ||
            admission.city ||
            "",


          // MARKSHEET NUMBER

          number:
            cert.marksheetNo ||
            cert.certificateNo ||
            "",


          // COURSE PERIOD

          period:
            cert.coursePeriod ||
            admission.coursePeriod ||
            cert.duration ||
            admission.duration ||
            "",


          // DATE OF BIRTH

          dob: dateOfBirth(
            cert.dob ||
            admission.dob ||
            admission.dateOfBirth
          ),


          // FRANCHISE LOGO

          logo:
            f.logo ||
            cert.logo ||
            "",


          // FRANCHISE SIGNATURE

          signature:
            f.signature ||
            f.franchiseSignature ||
            cert.franchiseSignature ||
            admission.franchiseSignature ||
            "",
        });
      }
    }

    load().catch((err) => {
      console.error(
        "MARKSHEET LOAD ERROR:",
        err
      );

      if (active) {
        setError(
          err.message ||
            "Unable to load marksheet."
        );
      }
    });

    return () => {
      active = false;
    };
  }, [cert]);


  // ====================================================
  // SAVE ADMIN SUBJECT CHANGES
  // ====================================================

  async function save() {
    if (!admin || !draft || busy) return;

    if (
      draft.some(
        (name) => !name.trim()
      )
    ) {
      alert("Enter every subject name.");

      return;
    }

    setBusy(true);

    try {

      // ================================================
      // PRESERVE ORIGINAL MARKS
      // ================================================

      const rows = data.rows.map(
        (row, i) => ({
          ...row,

          subject: draft[i].trim(),
        })
      );


      // ================================================
      // CHECK CURRENT EXAM RESULT
      // ================================================

      const fresh =
        await databases.getDocument(
          DB,

          "exam_results",

          data.exam.$id
        );

      if (
        fresh.$updatedAt !==
        data.exam.$updatedAt
      ) {
        throw new Error(
          "Result changed. Refresh first."
        );
      }


      // ================================================
      // FETCH LINKED SUBJECT RESULTS
      // ================================================

      const linked =
        await databases.listDocuments(
          DB,

          "student_subject_results",

          [
            Query.equal(
              "studentId",
              data.id
            ),

            Query.limit(500),
          ]
        );

      const updates = [];

      const skipped = [];


      // ================================================
      // MATCH EXISTING SUBJECTS
      // ================================================

      for (
        const [i, old] of data.rows.entries()
      ) {
        if (
          old.subject === rows[i].subject
        ) {
          continue;
        }

        const matches =
          linked.documents.filter(
            (d) =>
              d.subject === old.subject &&

              (
                !d.courseType ||
                d.courseType === "single"
              ) &&

              (
                data.exam.semesterNumber == null ||
                d.semesterNumber ===
                  data.exam.semesterNumber
              )
          );

        const uniqueSubject =
          data.rows.filter(
            (r) => r.subject === old.subject
          ).length === 1;

        if (
          matches.length === 1 &&
          uniqueSubject
        ) {
          updates.push([
            matches[0].$id,

            rows[i].subject,
          ]);

        } else if (
          linked.documents.length
        ) {
          skipped.push(old.subject);
        }
      }


      // ================================================
      // UPDATE CURRENT EXAM RESULT
      // ================================================

      const exam =
        await databases.updateDocument(
          DB,

          "exam_results",

          data.exam.$id,

          {
            marksArray:
              JSON.stringify(rows),
          }
        );

      setData({
        ...data,

        exam,

        rows,
      });

      setDraft(null);


      // ================================================
      // UPDATE LINKED SUBJECT NAMES
      // ================================================

      for (
        const [id, subject] of updates
      ) {
        try {
          await databases.updateDocument(
            DB,

            "student_subject_results",

            id,

            {
              subject,
            }
          );

        } catch {
          skipped.push(subject);
        }
      }


      // ================================================
      // SUCCESS MESSAGE
      // ================================================

      if (skipped.length) {
        alert(
          "Marksheet saved. Check linked subject records for " +
            skipped.join(", ")
        );

      } else {
        alert(
          "Subjects saved successfully."
        );
      }

    } catch (err) {
      console.error(
        "SUBJECT SAVE ERROR:",
        err
      );

      alert(
        err.message ||
          "Unable to save subjects."
      );

    } finally {
      setBusy(false);
    }
  }


  // ====================================================
  // DOWNLOAD HIGH QUALITY MARKSHEET PNG
  // ====================================================

  async function download() {
    if (
      busy ||
      draft ||
      !sheet.current
    ) {
      return;
    }

    setBusy(true);

    const node = sheet.current;

    const originals = [];

    try {

      // ================================================
      // WAIT FOR FONTS
      // ================================================

      await document.fonts.ready;


      // ================================================
      // CONVERT IMAGES TO BASE64
      // ================================================

      for (
        const img of node.querySelectorAll("img")
      ) {
        try {
          if (
            !img.src.startsWith("data:")
          ) {
            originals.push([
              img,

              img.getAttribute("src"),
            ]);

            img.src = await imageData(
              img.src
            );
          }

          await img.decode();

        } catch (err) {
          throw new Error(
            img.alt + " — " + err.message
          );
        }
      }


      // ================================================
      // GENERATE PNG
      // ================================================

      const link =
        document.createElement("a");

      link.href =
        await htmlToImage.toPng(
          node,

          {
            width: W,

            height: H,

            pixelRatio: 3,

            quality: 1,

            cacheBust: false,

            backgroundColor: "white",

            style: {
              transform: "none",

              transformOrigin: "top left",

              margin: "0",

              overflow: "hidden",
            },
          }
        );


      // ================================================
      // FILE NAME
      // ================================================

      const safeName = (
        data.name || "Student"
      ).replace(
        /[<>:"/\\|?*]/g,
        "_"
      );

      link.download =
        safeName + "_marksheet.png";

      document.body.appendChild(link);

      link.click();

      link.remove();

    } catch (err) {
      console.error(
        "MARKSHEET DOWNLOAD ERROR:",
        err
      );

      alert(
        "Download failed. " +
          err.message
      );

    } finally {

      // RESTORE ORIGINAL IMAGE URLS

      originals.forEach(
        ([img, src]) => {
          img.setAttribute(
            "src",
            src
          );
        }
      );

      setBusy(false);
    }
  }


  // ====================================================
  // ERROR SCREEN
  // ====================================================

  if (error) {
    return (
      <div className="p-8">

        <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-red-700">
          {error}
        </div>

      </div>
    );
  }


  // ====================================================
  // LOADING SCREEN
  // ====================================================

  if (!data) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">

        <div className="text-center">

          <div className="mx-auto mb-4 h-12 w-12 animate-spin rounded-full border-4 border-blue-200 border-t-blue-600" />

          <p className="font-semibold text-gray-600">
            Loading marksheet...
          </p>

        </div>

      </div>
    );
  }


  // ====================================================
  // FINAL MARKS
  // ====================================================

  const [
    theory,
    practical,
    total,
  ] = scores(data.rows);


  // ====================================================
  // FORMAT SUBJECT LIST
  // ====================================================

  const subjects = data.rows
    .map((r) =>
      String(r.subject || "")
        .replace(/\\n/g, "\n")
        .trim()
    )
    .join("\n");


  // ====================================================
  // BUTTON STYLE
  // ====================================================

  const btn =
    "rounded-lg px-5 py-2 font-semibold text-white transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed ";


  // ====================================================
  // PAGE DESIGN
  // ====================================================

  return (
    <div className="overflow-x-auto bg-slate-100 p-5">


      {/* ============================================= */}
      {/* PRINT SETTINGS */}
      {/* ============================================= */}

      <style>{`

        @media print {

          @page {
            size: A4 portrait;
            margin: 0;
          }

          body * {
            visibility: hidden;
          }

          #bnmi-sheet,
          #bnmi-sheet * {
            visibility: visible;
          }

          #bnmi-sheet {
            position: fixed !important;

            top: 0;

            left: 0;

            transform: scale(0.8818);

            transform-origin: top left;

            margin: 0 !important;

            print-color-adjust: exact;

            -webkit-print-color-adjust: exact;
          }

        }

      `}</style>


      {/* ============================================= */}
      {/* ACTION BUTTONS */}
      {/* ============================================= */}

      <div className="mx-auto mb-5 flex max-w-[900px] flex-wrap gap-3 print:hidden">


        {/* DOWNLOAD BUTTON */}

        <button
          className={
            btn +
            "bg-green-600 hover:bg-green-700"
          }

          disabled={busy || !!draft}

          onClick={download}
        >
          {busy && !draft
            ? "Downloading..."
            : "Download PNG"}
        </button>


        {/* PRINT BUTTON */}

        <button
          className={
            btn +
            "bg-blue-600 hover:bg-blue-700"
          }

          disabled={busy || !!draft}

          onClick={() => window.print()}
        >
          Print
        </button>


        {/* ADMIN EDIT BUTTON */}

        {admin && !draft && (
          <button
            className={
              btn +
              "bg-purple-600 hover:bg-purple-700"
            }

            disabled={busy}

            onClick={() =>
              setDraft(
                data.rows.map((r) =>
                  String(r.subject || "")
                    .replace(/\\n/g, "\n")
                )
              )
            }
          >
            Edit Subjects
          </button>
        )}


        {/* =========================================== */}
        {/* ADMIN SUBJECT EDIT PANEL */}
        {/* =========================================== */}

        {admin && draft && (
          <div className="w-full rounded-xl bg-white p-5 shadow-md">

            <h2 className="mb-4 text-lg font-bold text-gray-800">
              Edit Marksheet Subjects
            </h2>

            <p className="mb-4 text-sm text-gray-500">
              Edit the subject names below.
              Existing marks will be preserved.
            </p>

            {draft.map((text, i) => (
              <textarea
                key={i}

                rows={
                  draft.length === 1
                    ? 8
                    : 2
                }

                aria-label={
                  "Subject " + (i + 1)
                }

                disabled={busy}

                className="mb-3 w-full rounded-lg border border-gray-300 bg-white p-3 text-black outline-none focus:border-indigo-500"

                value={text}

                onChange={(e) =>
                  setDraft(
                    draft.map((v, j) =>
                      i === j
                        ? e.target.value
                        : v
                    )
                  )
                }
              />
            ))}


            {/* SAVE SUBJECTS */}

            <button
              className={
                btn +
                "bg-green-600 hover:bg-green-700"
              }

              disabled={busy}

              onClick={save}
            >
              {busy
                ? "Saving..."
                : "Save Subjects"}
            </button>


            {/* CANCEL */}

            <button
              className={
                btn +
                "ml-2 bg-gray-600 hover:bg-gray-700"
              }

              disabled={busy}

              onClick={() =>
                setDraft(null)
              }
            >
              Cancel
            </button>

          </div>
        )}

      </div>


      {/* ============================================= */}
      {/* ============================================= */}
      {/* NEW SINGLE MARKSHEET DESIGN */}
      {/* ALL ALIGNMENT CHANGES START HERE */}
      {/* ============================================= */}
      {/* ============================================= */}


      <div
        id="bnmi-sheet"

        ref={sheet}

        style={{
          position: "relative",

          width: W,

          height: H,

          margin: "0 auto",

          overflow: "hidden",

          background: "white",

          color: "black",

          fontFamily:
            "Arial, Helvetica, sans-serif",
        }}
      >


        {/* =========================================== */}
        {/* 1. MARKSHEET BACKGROUND */}
        {/* =========================================== */}

        {image(
          BG,

          "Marksheet background",

          0,       // LEFT
          0,       // TOP

          W,       // WIDTH
          H,       // HEIGHT

          {
            objectFit: "fill",
          }
        )}


        {/* =========================================== */}
        {/* 2. FRANCHISE LOGO - TOP CENTER */}
        {/* =========================================== */}

        {image(
          data.logo,

          "Franchise logo",

          401,     // LEFT
          35,      // TOP

          98,      // WIDTH
          98,      // HEIGHT

          {
            borderRadius: "50%",

            objectFit: "contain",

            backgroundColor: "white",
          }
        )}


        {/* =========================================== */}
        {/* 3. INSTITUTE NAME */}
        {/* =========================================== */}

        {line(
          data.institute?.toUpperCase(),

          174,     // LEFT
          135,     // TOP

          552,     // WIDTH
          29,      // HEIGHT

          23,      // FONT SIZE
          700      // FONT WEIGHT
        )}


        {/* =========================================== */}
        {/* 4. INSTITUTE CITY */}
        {/* =========================================== */}

        {line(
          data.city?.toUpperCase(),

          185,     // LEFT
          165,     // TOP

          530,     // WIDTH
          26,      // HEIGHT

          22,      // FONT SIZE
          700      // FONT WEIGHT
        )}


        {/* =========================================== */}
        {/* 5. QR CODE */}
        {/* =========================================== */}

        {image(
          data.qr,

          "Verification QR",

          709,     // LEFT
          180,     // TOP

          112,     // WIDTH
          112,     // HEIGHT

          {
            objectFit: "contain",

            backgroundColor: "white",
          }
        )}


        {/* =========================================== */}
        {/* 6. STUDENT NAME */}
        {/* =========================================== */}

        {line(
          data.name?.toUpperCase(),

          195,     // LEFT
          338,     // TOP

          510,     // WIDTH
          41,      // HEIGHT

          25,      // FONT SIZE
          700      // FONT WEIGHT
        )}


        {/* =========================================== */}
        {/* 7. COURSE NAME */}
        {/* =========================================== */}

        {line(
          data.course?.toUpperCase(),

          90,      // LEFT
          439,     // TOP

          720,     // WIDTH
          31,      // HEIGHT

          17,      // FONT SIZE
          700      // FONT WEIGHT
        )}


        {/* =========================================== */}
        {/* LEFT SIDE STUDENT DETAILS */}
        {/* =========================================== */}


        {/* 8. FATHER NAME */}

        {line(
          data.father,

          189,     // LEFT
          486,     // TOP

          360,     // WIDTH
          21,      // HEIGHT

          14,      // FONT SIZE
          400,     // FONT WEIGHT

          true     // LEFT ALIGNMENT
        )}


        {/* 9. MARKSHEET NUMBER */}

        {line(
          data.number,

          189,     // LEFT
          512,     // TOP

          360,     // WIDTH
          21,      // HEIGHT

          14,      // FONT SIZE
          400,     // FONT WEIGHT

          true
        )}


        {/* 10. INSTITUTE NAME */}

        {line(
          data.institute,

          189,     // LEFT
          538,     // TOP

          360,     // WIDTH
          21,      // HEIGHT

          14,      // FONT SIZE
          400,     // FONT WEIGHT

          true
        )}


        {/* =========================================== */}
        {/* RIGHT SIDE STUDENT DETAILS */}
        {/* =========================================== */}


        {/* 11. MOTHER NAME */}

        {line(
          data.mother,

          684,     // LEFT
          486,     // TOP

          180,     // WIDTH
          21,      // HEIGHT

          14,      // FONT SIZE
          400,     // FONT WEIGHT

          true
        )}


        {/* 12. COURSE PERIOD */}

        {line(
          data.period,

          684,     // LEFT
          512,     // TOP

          180,     // WIDTH
          21,      // HEIGHT

          14,      // FONT SIZE
          400,     // FONT WEIGHT

          true
        )}


        {/* 13. DATE OF BIRTH */}

        {line(
          data.dob,

          684,     // LEFT
          538,     // TOP

          180,     // WIDTH
          21,      // HEIGHT

          14,      // FONT SIZE
          400,     // FONT WEIGHT

          true
        )}


        {/* =========================================== */}
        {/* 14. SUBJECT LIST */}
        {/* =========================================== */}

        <div
          style={{
            ...box(
              86,      // LEFT
              637,     // TOP

              418,     // WIDTH
              302      // HEIGHT
            ),

            whiteSpace: "pre-wrap",

            overflowWrap: "anywhere",

            lineHeight: 1.55,

            fontSize: 14,

            fontWeight: 400,

            textAlign: "left",

            color: "#000000",
          }}

          ref={(el) => {
            if (!el) return;

            let size = 14;

            el.style.fontSize = "14px";

            // AUTO REDUCE FONT FOR LONG SUBJECT LIST

            while (
              el.scrollHeight > 302 &&
              size > 1
            ) {
              size -= 0.25;

              el.style.fontSize =
                size + "px";
            }
          }}
        >
          {subjects}
        </div>


        {/* =========================================== */}
        {/* 15. MAXIMUM MARKS */}
        {/* =========================================== */}

        {line(
          "100",

          524,     // LEFT
          659,     // TOP

          75,      // WIDTH
          32,      // HEIGHT

          18,      // FONT SIZE
          400      // FONT WEIGHT
        )}


        {/* =========================================== */}
        {/* 16. THEORY MARKS */}
        {/* =========================================== */}

        {line(
          theory,

          603,     // LEFT
          659,     // TOP

          75,      // WIDTH
          32,      // HEIGHT

          18,      // FONT SIZE
          400      // FONT WEIGHT
        )}


        {/* =========================================== */}
        {/* 17. PRACTICAL MARKS */}
        {/* =========================================== */}

        {line(
          practical,

          683,     // LEFT
          659,     // TOP

          75,      // WIDTH
          32,      // HEIGHT

          18,      // FONT SIZE
          400      // FONT WEIGHT
        )}


        {/* =========================================== */}
        {/* 18. TOTAL MARKS */}
        {/* =========================================== */}

        {line(
          total,

          763,     // LEFT
          659,     // TOP

          75,      // WIDTH
          32,      // HEIGHT

          18,      // FONT SIZE
          400      // FONT WEIGHT
        )}


        {/* =========================================== */}
        {/* 19. FINAL GRADE */}
        {/* =========================================== */}

        {line(
          "GRADE : " + gradeFor(total),

          75,      // LEFT
          952,     // TOP

          488,     // WIDTH
          41,      // HEIGHT

          18,      // FONT SIZE
          700      // FONT WEIGHT
        )}


        {/* =========================================== */}
        {/* 20. GRAND TOTAL */}
        {/* =========================================== */}

        {line(
          total,

          763,     // LEFT
          952,     // TOP

          75,      // WIDTH
          41,      // HEIGHT

          21,      // FONT SIZE
          700      // FONT WEIGHT
        )}


        {/* =========================================== */}
        {/* 21. FRANCHISE SIGNATURE */}
        {/* =========================================== */}

        {image(
          data.signature,

          "Franchise signature",

          59,      // LEFT
          1154,    // TOP

          172,     // WIDTH
          51,      // HEIGHT

          {
            objectFit: "contain",
          }
        )}

      </div>

    </div>
  );
}


// ======================================================
// POSITION HELPER
// ======================================================

function box(
  left,
  top,
  width,
  height
) {
  return {
    position: "absolute",

    left,

    top,

    width,

    height,

    boxSizing: "border-box",
  };
}


// ======================================================
// IMAGE HELPER
// ======================================================

function image(
  src,
  alt,
  x,
  y,
  w,
  h,
  style = {}
) {
  if (!src) return null;

  return (
    <img
      src={src}

      alt={alt}

      style={{
        ...box(x, y, w, h),

        objectFit: "contain",

        display: "block",

        ...style,
      }}
    />
  );
}


// ======================================================
// TEXT HELPER WITH AUTOMATIC FONT RESIZING
// ======================================================

function line(
  text,
  x,
  y,
  w,
  h,
  size,
  weight = 400,
  left = false
) {
  return (
    <div
      style={{
        ...box(x, y, w, h),

        display: "flex",

        alignItems: "center",

        justifyContent:
          left
            ? "flex-start"
            : "center",

        whiteSpace: "nowrap",

        fontWeight: weight,

        lineHeight: 1.1,

        color: "#000000",
      }}
    >

      <span
        style={{
          flex: "none",

          fontSize: size,
        }}

        ref={(el) => {
          if (!el) return;

          el.style.fontSize = size + "px";

          // AUTO FIT LONG TEXT

          if (el.offsetWidth > w) {
            el.style.fontSize =
              (size * (w - 1)) /
                el.offsetWidth +
              "px";
          }
        }}
      >
        {text}
      </span>

    </div>
  );
}