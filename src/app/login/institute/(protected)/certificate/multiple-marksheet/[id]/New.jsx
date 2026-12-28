"use client";

import { useEffect, useRef, useState } from "react";
import {
  usePrintSource,
} from "@/lib/bnmi-designs/PrintSource";
import { Query } from "appwrite";
import QRCode from "qrcode";
import html2canvas from "html2canvas";


// ======================================================
// CONFIGURATION
// ======================================================

const DB =
  process.env.NEXT_PUBLIC_APPWRITE_DATABASE_ID;

const BG =
  "/bnmi-designs/new/multiple-marksheet.jpeg";

const ADMIN = "bnmiindia123@gmail.com";

const W = 900;
const H = 1273;


// ======================================================
// GRADE CALCULATION
// ======================================================

function grade(p) {
  if (p >= 85) return "A+";

  if (p >= 70) return "A";

  if (p >= 55) return "B";

  if (p >= 40) return "C";

  if (p >= 35) return "D";

  return "F";
}


// ======================================================
// DATE OF BIRTH FORMAT
// ======================================================

function dob(value) {
  const text = String(value || "").trim();

  const m = text.match(
    /^(\d{4})-(\d{2})-(\d{2})/
  );

  if (m) {
    return [
      m[3],
      m[2],
      m[1],
    ].join(".");
  }

  return text.replace(/[-/]/g, ".");
}


// ======================================================
// NORMALIZE SUBJECT MARKS
// ======================================================

function normalize(row) {
  const objective = Number(
    row.objective ??
    row.theory ??
    0
  );

  const practical = Number(
    row.practical ?? 0
  );

  const total =
    Math.round(
      (objective + practical) * 100
    ) / 100;


  // VALIDATE SUBJECT MARKS

  if (
    ![objective, practical].every(
      (n) =>
        Number.isFinite(n) &&
        n >= 0 &&
        n <= 50
    )
  ) {
    throw new Error(
      "Check the marks for " +
        row.subject +
        ". Each section is out of 50."
    );
  }


  // CHECK SAVED TOTAL

  if (
    row.total != null &&
    row.total !== "" &&
    Number(row.total) !== total
  ) {
    throw new Error(
      "Stored total differs from the component marks for " +
        row.subject
    );
  }

  return {
    ...row,

    subject: String(
      row.subject || ""
    ).trim(),

    objective,

    practical,

    total,
  };
}


// ======================================================
// CONVERT IMAGE TO BASE64
// ======================================================

async function imageData(src) {
  if (src.startsWith("data:")) {
    return src;
  }

  const url = new URL(
    src,
    window.location.href
  );


  // ====================================================
  // FETCH IMAGE
  // ====================================================

  async function read(path) {
    const controller = new AbortController();

    const timer = setTimeout(
      () => controller.abort(),
      15000
    );

    try {
      const res = await fetch(path, {
        signal: controller.signal,
      });

      if (!res.ok) {
        throw new Error(
          "HTTP " + res.status
        );
      }

      const blob = await res.blob();

      if (!blob.type.startsWith("image/")) {
        throw new Error(
          "Invalid image"
        );
      }

      return await new Promise(
        (resolve, reject) => {
          const reader = new FileReader();

          reader.onload = () => {
            resolve(reader.result);
          };

          reader.onerror = () => {
            reject(
              new Error(
                "Image conversion failed"
              )
            );
          };

          reader.readAsDataURL(blob);
        }
      );

    } finally {
      clearTimeout(timer);
    }
  }


  // ====================================================
  // DIRECT IMAGE FIRST
  // ====================================================

  try {
    return await read(url.href);

  } catch (err) {

    if (
      url.origin === window.location.origin
    ) {
      throw err;
    }


    // FALLBACK TO LOGO PROXY

    return read(
      "/api/logo-proxy?url=" +
        encodeURIComponent(url.href)
    );
  }
}


// ======================================================
// MAIN MULTIPLE MARKSHEET COMPONENT
// ======================================================

export default function PrintMarksheetMultiple({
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

  const [busy, setBusy] = useState("");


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
          "An approved certificate is required."
        );
      }

      const id = cert.studentId;


      // ================================================
      // FETCH ADMISSION, EXAM AND SUBJECT RESULTS
      // ================================================

      const [
        a,
        exams,
        results,
      ] = await Promise.all([

        // STUDENT ADMISSION

        databases.getDocument(
          DB,

          "student_admissions",

          id
        ),


        // EXAM RESULTS

        databases.listDocuments(
          DB,

          "exam_results",

          [
            Query.equal(
              "studentId",
              id
            ),

            Query.limit(100),
          ]
        ),


        // SUBJECT RESULTS

        databases.listDocuments(
          DB,

          "student_subject_results",

          [
            Query.equal(
              "studentId",
              id
            ),

            Query.orderAsc("$createdAt"),

            Query.limit(500),
          ]
        ),
      ]);


      // ================================================
      // VALIDATE SUBJECT LIST
      // ================================================

      if (
        results.total >
        results.documents.length
      ) {
        throw new Error(
          "Incomplete subject list."
        );
      }


      // ================================================
      // FILTER MULTIPLE COURSE
      // ================================================

      const multiple = (r) =>
        !r.courseType ||
        r.courseType === "multiple";

      const choices =
        exams.documents.filter(multiple);


      // ================================================
      // FIND CORRECT EXAM RESULT
      // ================================================

      const matches = choices.filter(
        (r) =>
          (
            cert.resultId &&
            r.$id === cert.resultId
          ) ||
          (
            cert.certificateNo &&
            r.certificateNo ===
              cert.certificateNo
          )
      );

      const exam =
        matches.length === 1
          ? matches[0]
          : choices.length === 1
          ? choices[0]
          : null;

      if (!exam) {
        throw new Error(
          "Cannot identify a unique Multiple exam for this student."
        );
      }


      // ================================================
      // PREPARE SUBJECT MARKS
      // ================================================

      const rows = results.documents
        .filter(
          (r) =>
            multiple(r) &&

            (
              !r.resultId ||
              r.resultId === exam.$id
            ) &&

            (
              r.semesterNumber == null ||
              exam.semesterNumber == null ||
              Number(r.semesterNumber) ===
                Number(exam.semesterNumber)
            )
        )
        .map(normalize);

      if (!rows.length) {
        throw new Error(
          "No subject marks found."
        );
      }

      if (
        choices.length > 1 &&
        rows.some((r) => !r.resultId)
      ) {
        throw new Error(
          "Multiple exams found. Check which subject records belong to this exam."
        );
      }


      // ================================================
      // FETCH FRANCHISE DETAILS
      // ================================================

      let f = {};

      const email =
        cert.franchiseEmail ||
        a.franchiseEmail;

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
      // PARENT DETAILS
      // ================================================

      const father =
        cert.fatherName ||
        a.fatherName ||
        "";

      const mother =
        cert.motherName ||
        a.motherName ||
        "";

      const relation =
        cert.relationType ||
        a.relationType ||
        "S/O";


      // ================================================
      // PARENT VISIBILITY
      // ================================================

      const showFather =
        String(
          cert.showFatherInCertificate ??
            a.showFatherInCertificate ??
            true
        ).toLowerCase() === "true";

      const showMother =
        String(
          cert.showMotherInCertificate ??
            a.showMotherInCertificate ??
            false
        ).toLowerCase() === "true";


      // ================================================
      // STUDENT NAME
      // ================================================

      const name =
        cert.studentName ||
        a.studentName ||
        "";


      // ================================================
      // STUDENT NAME WITH PARENT NAME
      // ================================================

      const title = [
        name,

        showFather &&
          father &&
          relation + " " + father,

        showMother &&
          mother &&
          relation + " " + mother,

      ]
        .filter(Boolean)
        .join(" ")
        .toUpperCase();


      // ================================================
      // GENERATE VERIFICATION QR CODE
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
          name,

          title,

          father,

          mother,

          qr,

          rows,

          exam,


          // COURSE NAME

          course:
            cert.course ||
            a.courseName ||
            "",


          // INSTITUTE NAME

          institute:
            cert.instituteName ||
            a.instituteName ||
            f.instituteName ||
            "",


          // CITY

          city:
            cert.city ||
            f.city ||
            a.city ||
            "",


          // MARKSHEET NUMBER

          number:
            cert.marksheetNo ||
            cert.certificateNo ||
            "",


          // COURSE PERIOD

          period:
            cert.coursePeriod ||
            a.coursePeriod ||
            cert.duration ||
            a.duration ||
            "",


          // DATE OF BIRTH

          birth: dob(
            cert.dob ||
            a.dob ||
            a.dateOfBirth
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
            "",
        });
      }
    }

    load().catch((err) => {
      console.error(
        "MULTIPLE MARKSHEET LOAD ERROR:",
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
  // SAVE SUBJECT CHANGES
  // ====================================================

  async function save() {
    if (
      !admin ||
      !draft ||
      busy
    ) {
      return;
    }

    if (
      draft.some(
        (v) => !v.trim()
      )
    ) {
      alert(
        "Enter every subject name."
      );

      return;
    }

    setBusy("save");

    try {

      // ================================================
      // UPDATED SUBJECT NAMES
      // ================================================

      const rows = data.rows.map(
        (r, i) => ({
          ...r,

          subject: draft[i].trim(),
        })
      );


      // ================================================
      // FIND CHANGED SUBJECTS
      // ================================================

      const changed = rows.filter(
        (r, i) =>
          r.subject !==
          data.rows[i].subject
      );

      if (!changed.length) {
        setDraft(null);

        return;
      }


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
      // CHECK SUBJECT RECORDS
      // ================================================

      for (const row of rows) {
        const current =
          await databases.getDocument(
            DB,

            "student_subject_results",

            row.$id
          );

        if (
          current.$updatedAt !==
          row.$updatedAt
        ) {
          throw new Error(
            "Subject data changed. Refresh first."
          );
        }
      }


      // ================================================
      // UPDATE SUBJECT COLLECTION
      // ================================================

      for (const row of changed) {
        const updated =
          await databases.updateDocument(
            DB,

            "student_subject_results",

            row.$id,

            {
              subject: row.subject,
            }
          );

        row.$updatedAt =
          updated.$updatedAt;
      }


      // ================================================
      // UPDATE EXAM RESULTS COLLECTION
      // ================================================

      const exam =
        await databases.updateDocument(
          DB,

          "exam_results",

          data.exam.$id,

          {
            subjects: rows
              .map((r) => r.subject)
              .join(", "),

            marksArray: JSON.stringify(
              rows.map(
                ({
                  subject,
                  objective,
                  practical,
                  total,
                }) => ({
                  subject,

                  objective,

                  practical,

                  total,
                })
              )
            ),
          }
        );


      // ================================================
      // UPDATE CURRENT PAGE
      // ================================================

      setData({
        ...data,

        exam,

        rows,
      });

      setDraft(null);

      alert(
        "Subjects saved successfully."
      );

    } catch (err) {
      console.error(
        "SUBJECT SAVE ERROR:",
        err
      );

      alert(
        "Save incomplete. Refresh and check the records. " +
          err.message
      );

    } finally {
      setBusy("");
    }
  }


  // ====================================================
  // DOWNLOAD MULTIPLE MARKSHEET
  // ====================================================

  async function download() {
    if (
      !sheet.current ||
      busy ||
      draft
    ) {
      return;
    }

    setBusy("download");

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
            img.alt +
              " — " +
              err.message
          );
        }
      }


      // ================================================
      // GENERATE HIGH QUALITY CANVAS
      // ================================================

      const canvas = await html2canvas(
        node,

        {
          scale: 3,

          width: W,

          height: H,

          backgroundColor: "#ffffff",

          logging: false,

          useCORS: true,

          allowTaint: false,

          imageTimeout: 20000,


          // ============================================
          // REMOVE EXTERNAL CSS FROM EXPORT CLONE
          // ============================================

          onclone(doc, clone) {
            doc
              .querySelectorAll(
                "style, link[rel=stylesheet]"
              )
              .forEach(
                (el) => el.remove()
              );

            clone.style.margin = "0";

            clone.style.textAlign = "left";

            clone.style.fontWeight = "400";
          },
        }
      );


      // ================================================
      // CONVERT CANVAS TO PNG
      // ================================================

      const blob = await new Promise(
        (resolve) =>
          canvas.toBlob(
            resolve,
            "image/png"
          )
      );

      if (!blob?.size) {
        throw new Error(
          "Empty PNG."
        );
      }


      // ================================================
      // DOWNLOAD FILE
      // ================================================

      const link =
        document.createElement("a");

      const url =
        URL.createObjectURL(blob);

      link.href = url;

      const safeName = (
        data.name || "Student"
      ).replace(
        /[<>:"/\\|?*]/g,
        "_"
      );

      link.download =
        safeName +
        "_multiple_marksheet.png";

      document.body.appendChild(link);

      link.click();

      link.remove();

      setTimeout(() => {
        URL.revokeObjectURL(url);
      }, 30000);

    } catch (err) {
      console.error(
        "DOWNLOAD ERROR:",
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

      setBusy("");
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
            Loading multiple marksheet...
          </p>

        </div>

      </div>
    );
  }


  // ====================================================
  // BUTTON STYLING
  // ====================================================

  const btn =
    "rounded-lg px-5 py-3 font-semibold text-white transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed ";


  // ====================================================
  // PAGE UI
  // ====================================================

  return (
    <div className="overflow-x-auto bg-slate-100 p-5">


      {/* ============================================= */}
      {/* ACTION BUTTONS */}
      {/* ============================================= */}

      <div className="mx-auto mb-5 flex max-w-[900px] flex-wrap gap-3">


        {/* DOWNLOAD BUTTON */}

        <button
          className={
            btn +
            "bg-green-600 hover:bg-green-700"
          }

          onClick={download}

          disabled={!!busy || !!draft}
        >
          {busy === "download"
            ? "Downloading..."
            : "Download PNG"}
        </button>


        {/* ADMIN EDIT BUTTON */}

        {admin && !draft && (
          <button
            className={
              btn +
              "bg-blue-600 hover:bg-blue-700"
            }

            disabled={!!busy}

            onClick={() =>
              setDraft(
                data.rows.map(
                  (r) => r.subject
                )
              )
            }
          >
            Edit Subjects
          </button>
        )}


        {/* =========================================== */}
        {/* EDIT SUBJECT PANEL */}
        {/* =========================================== */}

        {admin && draft && (
          <div className="grid w-full gap-3 rounded-xl bg-white p-5 shadow-md">

            <h2 className="text-lg font-bold text-gray-800">
              Edit Multiple Marksheet Subjects
            </h2>

            <p className="mb-2 text-sm text-gray-500">
              Edit subject names below. Existing
              objective and practical marks will
              be preserved.
            </p>

            {draft.map((value, i) => (
              <label
                key={data.rows[i].$id}

                className="flex items-center gap-2"
              >

                <span className="min-w-[30px] font-semibold">
                  {i + 1})
                </span>

                <input
                  className="w-full rounded-lg border border-gray-300 bg-white p-3 text-black outline-none focus:border-blue-500"

                  value={value}

                  disabled={!!busy}

                  onChange={(e) =>
                    setDraft(
                      draft.map(
                        (v, j) =>
                          i === j
                            ? e.target.value
                            : v
                      )
                    )
                  }
                />

              </label>
            ))}


            {/* SAVE AND CANCEL BUTTONS */}

            <div>

              <button
                className={
                  btn +
                  "bg-green-600 hover:bg-green-700"
                }

                disabled={!!busy}

                onClick={save}
              >
                {busy === "save"
                  ? "Saving..."
                  : "Save Subjects"}
              </button>


              <button
                className={
                  btn +
                  "ml-2 bg-gray-600 hover:bg-gray-700"
                }

                disabled={!!busy}

                onClick={() =>
                  setDraft(null)
                }
              >
                Cancel
              </button>

            </div>

          </div>
        )}

      </div>


      {/* ============================================= */}
      {/* MULTIPLE MARKSHEET PREVIEW */}
      {/* ============================================= */}

      <Marksheet
        data={data}

        sheet={sheet}
      />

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
        ...box(
          x,
          y,
          w,
          h
        ),

        display: "block",

        objectFit: "contain",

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
  weight = 700,
  left = false
) {
  return (
    <div
      style={{
        ...box(
          x,
          y,
          w,
          h
        ),

        display: "flex",

        alignItems: "center",

        justifyContent:
          left
            ? "flex-start"
            : "center",

        whiteSpace: "nowrap",

        fontWeight: weight,

        fontSize: size,

        lineHeight: 1.1,

        color: "#000000",
      }}
    >

      <span
        style={{
          flex: "none",
        }}

        ref={(el) => {
          if (!el) return;

          el.style.fontSize =
            size + "px";


          // AUTO RESIZE LONG TEXT

          if (el.offsetWidth > w) {
            el.style.fontSize =
              (
                size * (w - 1)
              ) /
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


// ======================================================
// ======================================================
// NEW MULTIPLE MARKSHEET DESIGN
// ALL ALIGNMENT CHANGES START HERE
// ======================================================
// ======================================================

function Marksheet({
  data: d,
  sheet,
}) {

  // ====================================================
  // TOTAL NUMBER OF SUBJECTS
  // ====================================================

  const count = d.rows.length;


  // ====================================================
  // TOTAL MARKS
  // ====================================================

  const total =
    Math.round(
      d.rows.reduce(
        (sum, r) => sum + r.total,
        0
      ) * 100
    ) / 100;


  // ====================================================
  // MAXIMUM MARKS
  // ====================================================

  const max = count * 100;


  // ====================================================
  // PERCENTAGE
  // ====================================================

  const percent = (
    (total * 100) / max
  ).toFixed(2);


  // ====================================================
  // AUTOMATIC SUBJECT ROW SPACING
  // ====================================================

  const step = Math.min(
    27.1,
    290 / count
  );

  const first =
    792 -
    ((count - 1) * step) / 2;


  // ====================================================
  // AUTOMATIC SUBJECT FONT SIZE
  // ====================================================

  const font = Math.min(
    14,
    step * 0.76
  );


  return (
    <div
      ref={sheet}

      style={{
        position: "relative",

        width: W,

        height: H,

        margin: "0 auto",

        background: "#ffffff",

        color: "#000000",

        overflow: "hidden",

        fontFamily:
          "Arial, Helvetica, sans-serif",
      }}
    >


      {/* ============================================= */}
      {/* 1. MARKSHEET BACKGROUND */}
      {/* ============================================= */}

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


      {/* ============================================= */}
      {/* 2. FRANCHISE LOGO - TOP CENTER */}
      {/* ============================================= */}

      {image(
        d.logo,

        "Institute logo",

        401,     // LEFT
        35,      // TOP

        98,      // WIDTH
        98,      // HEIGHT

        {
          borderRadius: "50%",

          objectFit: "contain",

          backgroundColor: "#ffffff",
        }
      )}


      {/* ============================================= */}
      {/* 3. INSTITUTE NAME */}
      {/* ============================================= */}

      {line(
        d.institute.toUpperCase(),

        173,     // LEFT
        135,     // TOP

        554,     // WIDTH
        29,      // HEIGHT

        23,      // FONT SIZE
        700      // FONT WEIGHT
      )}


      {/* ============================================= */}
      {/* 4. INSTITUTE CITY */}
      {/* ============================================= */}

      {line(
        d.city.toUpperCase(),

        185,     // LEFT
        165,     // TOP

        530,     // WIDTH
        26,      // HEIGHT

        22,      // FONT SIZE
        700      // FONT WEIGHT
      )}


      {/* ============================================= */}
      {/* 5. VERIFICATION QR CODE */}
      {/* ============================================= */}

      {image(
        d.qr,

        "Verification QR",

        709,     // LEFT
        180,     // TOP

        112,     // WIDTH
        112,     // HEIGHT

        {
          objectFit: "contain",

          backgroundColor: "#ffffff",
        }
      )}


      {/* ============================================= */}
      {/* 6. STUDENT NAME WITH PARENT NAME */}
      {/* ============================================= */}

      {line(
        d.title,

        192,     // LEFT
        338,     // TOP

        516,     // WIDTH
        41,      // HEIGHT

        25,      // FONT SIZE
        700      // FONT WEIGHT
      )}


      {/* ============================================= */}
      {/* 7. COURSE NAME */}
      {/* ============================================= */}

      {line(
        d.course.toUpperCase(),

        88,      // LEFT
        439,     // TOP

        724,     // WIDTH
        31,      // HEIGHT

        17,      // FONT SIZE
        700      // FONT WEIGHT
      )}


      {/* ============================================= */}
      {/* LEFT SIDE STUDENT INFORMATION */}
      {/* ============================================= */}


      {/* 8. FATHER NAME */}

      {line(
        d.father,

        189,     // LEFT
        484,     // TOP

        360,     // WIDTH
        21,      // HEIGHT

        14,      // FONT SIZE
        400,     // FONT WEIGHT

        true     // LEFT ALIGNMENT
      )}


      {/* 9. MARKSHEET NUMBER */}

      {line(
        d.number,

        189,     // LEFT
        510,     // TOP

        360,     // WIDTH
        21,      // HEIGHT

        14,      // FONT SIZE
        400,     // FONT WEIGHT

        true
      )}


      {/* 10. INSTITUTE NAME */}

      {line(
        d.institute,

        189,     // LEFT
        536,     // TOP

        360,     // WIDTH
        21,      // HEIGHT

        14,      // FONT SIZE
        400,     // FONT WEIGHT

        true
      )}


      {/* ============================================= */}
      {/* RIGHT SIDE STUDENT INFORMATION */}
      {/* ============================================= */}


      {/* 11. MOTHER NAME */}

      {line(
        d.mother,

        684,     // LEFT
        484,     // TOP

        180,     // WIDTH
        21,      // HEIGHT

        14,      // FONT SIZE
        400,     // FONT WEIGHT

        true
      )}


      {/* 12. COURSE PERIOD */}

      {line(
        d.period,

        684,     // LEFT
        510,     // TOP

        180,     // WIDTH
        21,      // HEIGHT

        14,      // FONT SIZE
        400,     // FONT WEIGHT

        true
      )}


      {/* 13. DATE OF BIRTH */}

      {line(
        d.birth,

        684,     // LEFT
        536,     // TOP

        180,     // WIDTH
        21,      // HEIGHT

        14,      // FONT SIZE
        400,     // FONT WEIGHT

        true
      )}


      {/* ============================================= */}
      {/* 14. MULTIPLE SUBJECT MARKS TABLE */}
      {/* ============================================= */}

      {d.rows.map((r, i) => {

        // AUTOMATIC ROW POSITION

        const y =
          first +
          i * step -
          step / 2;

        return (
          <div key={r.$id}>


            {/* ======================================= */}
            {/* SUBJECT NAME WITH NUMBER */}
            {/* ======================================= */}

            {line(
              (i + 1) +
                ") " +
                r.subject,

              77,      // LEFT
              y,       // AUTOMATIC TOP

              385,     // WIDTH
              step,    // ROW HEIGHT

              font,    // FONT SIZE
              700,     // FONT WEIGHT

              true
            )}


            {/* ======================================= */}
            {/* OBJECTIVE OUT OF */}
            {/* ======================================= */}

            {line(
              50,

              472,     // LEFT
              y,       // TOP

              55,      // WIDTH
              step,    // HEIGHT

              font,
              700
            )}


            {/* ======================================= */}
            {/* OBJECTIVE SCORED */}
            {/* ======================================= */}

            {line(
              r.objective,

              530,     // LEFT
              y,       // TOP

              57,      // WIDTH
              step,    // HEIGHT

              font,
              700
            )}


            {/* ======================================= */}
            {/* PRACTICAL OUT OF */}
            {/* ======================================= */}

            {line(
              50,

              590,     // LEFT
              y,       // TOP

              52,      // WIDTH
              step,    // HEIGHT

              font,
              700
            )}


            {/* ======================================= */}
            {/* PRACTICAL SCORED */}
            {/* ======================================= */}

            {line(
              r.practical,

              645,     // LEFT
              y,       // TOP

              58,      // WIDTH
              step,    // HEIGHT

              font,
              700
            )}


            {/* ======================================= */}
            {/* TOTAL OUT OF */}
            {/* ======================================= */}

            {line(
              100,

              706,     // LEFT
              y,       // TOP

              62,      // WIDTH
              step,    // HEIGHT

              font,
              700
            )}


            {/* ======================================= */}
            {/* TOTAL SCORED */}
            {/* ======================================= */}

            {line(
              r.total,

              771,     // LEFT
              y,       // TOP

              66,      // WIDTH
              step,    // HEIGHT

              font,
              700
            )}

          </div>
        );
      })}


      {/* ============================================= */}
      {/* 15. GRAND TOTAL */}
      {/* ============================================= */}

      {line(
        "Total : " + total,

        682,     // LEFT
        948,     // TOP

        150,     // WIDTH
        41,      // HEIGHT

        21,      // FONT SIZE
        700      // FONT WEIGHT
      )}


      {/* ============================================= */}
      {/* 16. PERCENTAGE */}
      {/* ============================================= */}

      {line(
        "Percentage : " +
          percent +
          "%",

        151,     // LEFT
        992,     // TOP

        158,     // WIDTH
        30,      // HEIGHT

        14,      // FONT SIZE
        700      // FONT WEIGHT
      )}


      {/* ============================================= */}
      {/* 17. FINAL GRADE */}
      {/* ============================================= */}

      {line(
        "Grade : " +
          grade(Number(percent)),

        312,     // LEFT
        992,     // TOP

        78,      // WIDTH
        30,      // HEIGHT

        14,      // FONT SIZE
        700      // FONT WEIGHT
      )}


      {/* ============================================= */}
      {/* 18. TOTAL MARKS SUMMARY */}
      {/* ============================================= */}

      {line(
        "Total Marks : " +
          total +
          " / " +
          max,

        399,     // LEFT
        992,     // TOP

        189,     // WIDTH
        30,      // HEIGHT

        14,      // FONT SIZE
        700      // FONT WEIGHT
      )}


      {/* ============================================= */}
      {/* 19. FRANCHISE DIRECTOR SIGNATURE */}
      {/* ============================================= */}

      {image(
        d.signature,

        "Franchise signature",

        55,      // LEFT
        1157,    // TOP

        166,     // WIDTH
        50,      // HEIGHT

        {
          objectFit: "contain",
        }
      )}

    </div>
  );
}