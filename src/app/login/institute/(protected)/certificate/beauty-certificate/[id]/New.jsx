"use client";


import {
  enrollmentNumber
} from "@/lib/enrollment.mjs";

import { useEffect, useRef, useState } from "react";
import {
  usePrintSource,
} from "@/lib/bnmi-designs/PrintSource";
import { Query } from "appwrite";
import QRCode from "qrcode";
import * as htmlToImage from "html-to-image";


// ======================================================
// CONFIGURATION
// ======================================================

const DB =
  process.env.NEXT_PUBLIC_APPWRITE_DATABASE_ID;

const ENDPOINT =
  process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT;

const PROJECT =
  process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID;

const BUCKET = "6986e8a4001925504f6b";

const ADMIN = "bnmiindia123@gmail.com";


// ======================================================
// ADMIN EDIT FIELDS
// ======================================================

const fields = {
  studentName: "Student Name",

  relationType: "Relation Type",

  fatherName: "Father Name",

  motherName: "Mother Name",

  course: "Course Name",

  duration: "Course Duration",

  coursePeriod: "Course Period",

  grade: "Grade",

  marks: "Marks",

  instituteName: "Institute Name",

  city: "City",

  issueDate: "Issue Date (DD-MM-YYYY)",
};


// ======================================================
// APPWRITE IMAGE URL
// ======================================================

function fileUrl(id) {
  if (!id) return "";

  if (/^(https?:|data:|\/)/i.test(id)) {
    return id;
  }

  return (
    ENDPOINT +
    "/storage/buckets/" +
    BUCKET +
    "/files/" +
    encodeURIComponent(id) +
    "/view?project=" +
    PROJECT
  );
}


// ======================================================
// FORMAT ISSUE DATE
// ======================================================

function formatDate(value) {
  const text = String(value || "").trim();

  const iso = text.match(
    /^(\d{4})-(\d{2})-(\d{2})/
  );

  if (iso) {
    return [
      iso[3],
      iso[2],
      iso[1],
    ].join("-");
  }

  return text.replaceAll("/", "-");
}


// ======================================================
// CALCULATE GRADE
// ======================================================

function gradeFor(n) {
  if (n >= 85) return "A+";

  if (n >= 70) return "A";

  if (n >= 55) return "B";

  if (n >= 40) return "C";

  return "F";
}


// ======================================================
// CONVERT IMAGE TO BASE64
// ======================================================

async function embedImage(src) {
  if (src.startsWith("data:")) {
    return src;
  }

  const url = new URL(
    src,
    window.location.origin
  );

  let res;

  // TRY DIRECT IMAGE FIRST

  try {
    res = await fetch(url.href);
  } catch {
    res = null;
  }

  // FALLBACK TO LOGO PROXY

  if (
    !res?.ok &&
    url.origin !== window.location.origin
  ) {
    res = await fetch(
      "/api/logo-proxy?url=" +
        encodeURIComponent(url.href)
    );
  }

  if (!res?.ok) {
    throw new Error(
      "Image unavailable"
    );
  }

  const blob = await res.blob();

  return new Promise((resolve, reject) => {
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
  });
}


// ======================================================
// MAIN BEAUTY CERTIFICATE COMPONENT
// ======================================================

export default function PrintCertificate({
  approvedRecord: cert,
}) {
  const {
  databases,
  account,
} = usePrintSource();
  const printRef = useRef(null);

  const [student, setStudent] =
    useState(null);

  const [draft, setDraft] =
    useState(null);

  const [admin, setAdmin] =
    useState(false);

  const [error, setError] =
    useState("");

  const [busy, setBusy] =
    useState("");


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
  // LOAD CERTIFICATE
  // ====================================================

  useEffect(() => {
    let active = true;

    async function load() {
      setStudent(null);

      setDraft(null);

      setError("");


      // ================================================
      // APPROVED CERTIFICATE
      // ================================================

      if (
        !cert?.$id ||
        !cert.studentId ||
        cert.status !== "approved"
      ) {
        throw new Error(
          "An approved certificate is required."
        );
      }


      // ================================================
      // STUDENT ADMISSION DETAILS
      // ================================================

      let a = {};

      let f = {};

      try {
        a = await databases.getDocument(
          DB,

          "student_admissions",

          cert.studentId
        );

      } catch (err) {
        console.warn(
          "Using saved student details",
          err
        );
      }


      // ================================================
      // FRANCHISE DETAILS
      // ================================================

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
      // VERIFICATION URL
      // ================================================

      const verifyUrl =
        cert.verifyUrl ||
        "https://www.bnmiindia.org/beauty-verification/" +
          cert.studentId;


      // ================================================
      // GENERATE QR CODE
      // ================================================

      const qrCode =
        cert.qrCode ||
        (await QRCode.toDataURL(
          verifyUrl,

          {
            width: 500,

            margin: 4,

            errorCorrectionLevel: "M",

            color: {
              dark: "#000000",

              light: "#ffffff",
            },
          }
        ));


      // ================================================
      // BOOLEAN CONVERSION
      // ================================================

      const flag = (value) =>
        String(value).toLowerCase() ===
        "true";


      // ================================================
      // FINAL CERTIFICATE INFORMATION
      // ================================================

      if (active) {
        setStudent({

          // STUDENT NAME

          studentName:
            cert.studentName ||
            a.studentName ||
            "",


          // RELATION TYPE

          relationType:
            cert.relationType ||
            a.relationType ||
            "S/O",


          // FATHER NAME

          fatherName:
            cert.fatherName ||
            a.fatherName ||
            "",


          // MOTHER NAME

          motherName:
            cert.motherName ||
            a.motherName ||
            "",


          // SHOW FATHER

          showFatherInCertificate:
            flag(
              cert.showFatherInCertificate ??
                a.showFatherInCertificate
            ),


          // SHOW MOTHER

          showMotherInCertificate:
            flag(
              cert.showMotherInCertificate ??
                a.showMotherInCertificate
            ),


          // COURSE

          course:
            cert.course ||
            a.courseName ||
            "",


          // COURSE DURATION

          duration:
            cert.duration ||
            a.duration ||
            a.courseDuration ||
            "",


          // COURSE PERIOD

          coursePeriod:
            cert.coursePeriod ||
            a.coursePeriod ||
            "",


          // MARKS

          marks:
            cert.marks ??
            a.marks ??
            "",


          // GRADE

          grade:
            cert.grade ||
            "",


          // INSTITUTE NAME

          instituteName:
            cert.instituteName ||
            a.instituteName ||
            f.instituteName ||
            "",


          // CITY

          city:
            cert.city ||
            f.city ||
            f.address ||
            "",

            enrollmentNumber: enrollmentNumber(cert.studentId),

          // CERTIFICATE NUMBER

          certificateNo:
            cert.certificateNo ||
            "",

          // ISSUE DATE

          issueDate:
            formatDate(
              cert.issueDate
            ),


          // QR CODE

          qrCode,


          // LATEST FRANCHISE LOGO

          logo:
            f.logo ||
            cert.logo ||
            "",


          // FRANCHISE OWNER NAME

          ownerName:
            cert.ownerName ||
            f.ownerName ||
            f.owner ||
            f.name ||
            "",


          // LATEST FRANCHISE SIGNATURE

          franchiseSignature:
            f.signature ||
            f.franchiseSignature ||
            cert.franchiseSignature ||
            "",


          // LATEST STUDENT PHOTO

          photoId:
            a.photoId ||
            cert.photoId ||
            "",


          // LATEST STUDENT SIGNATURE

          signatureId:
            a.signatureId ||
            cert.signatureId ||
            "",
        });
      }
    }

    load().catch((err) => {
      console.error(
        "CERTIFICATE LOAD ERROR:",
        err
      );

      if (active) {
        setError(
          err.message ||
            "Unable to load certificate."
        );
      }
    });

    return () => {
      active = false;
    };
  }, [cert]);


  // ====================================================
  // SAVE ADMIN CHANGES
  // ====================================================

  async function save() {
    if (
      !admin ||
      !draft ||
      busy
    ) {
      return;
    }

    const s = draft;

    const marks = Number(s.marks);


    // VALIDATE MARKS

    if (
      !String(s.marks).trim() ||
      !Number.isFinite(marks) ||
      marks < 0 ||
      marks > 100
    ) {
      alert(
        "Enter marks between 0 and 100."
      );

      return;
    }

    setBusy("save");

    try {

      // ================================================
      // COMMON STUDENT DETAILS
      // ================================================

      const shared = {
        studentName: s.studentName,

        fatherName: s.fatherName,

        motherName: s.motherName,

        instituteName: s.instituteName,
      };


      const details = {
        ...shared,

        relationType: s.relationType,

        duration: s.duration,

        coursePeriod: s.coursePeriod,
      };


      const parents = {
        showFatherInCertificate:
          s.showFatherInCertificate,

        showMotherInCertificate:
          s.showMotherInCertificate,
      };


      const grade =
        s.grade.trim() ||
        gradeFor(marks);


      // ================================================
      // 1. UPDATE CERTIFICATE
      // ================================================

      await databases.updateDocument(
        DB,

        "certificates",

        cert.$id,

        {
          ...details,

          ...parents,

          course: s.course,

          city: s.city,

          issueDate: s.issueDate,

          marks,

          grade,
        }
      );


      // ================================================
      // 2. UPDATE STUDENT ADMISSION
      // ================================================

      await databases.updateDocument(
        DB,

        "student_admissions",

        cert.studentId,

        {
          ...details,

          ...parents,

          courseName: s.course,
        }
      );


      // ================================================
      // SYNC OTHER COLLECTIONS
      // ================================================

      async function sync(
        collection,
        values
      ) {
        const res =
          await databases.listDocuments(
            DB,

            collection,

            [
              Query.equal(
                "studentId",
                cert.studentId
              ),
            ]
          );

        await Promise.all(
          res.documents.map((doc) =>
            databases.updateDocument(
              DB,

              collection,

              doc.$id,

              values
            )
          )
        );
      }


      // ================================================
      // 3. UPDATE EXAM RESULTS
      // ================================================

      await sync(
        "exam_results",

        {
          ...details,

          courseName: s.course,
        }
      );


      // ================================================
      // 4. UPDATE SUBJECT RESULTS
      // ================================================

      await sync(
        "student_subject_results",

        {
          ...shared,

          course: s.course,
        }
      );


      // ================================================
      // UPDATE CURRENT PAGE
      // ================================================

      setStudent({
        ...s,

        marks,

        grade,
      });

      setDraft(null);

      alert(
        "Certificate saved successfully."
      );

    } catch (err) {
      console.error(
        "SAVE ERROR:",
        err
      );

      alert(
        "Save incomplete. Some records may have changed. " +
          err.message
      );

    } finally {
      setBusy("");
    }
  }


  // ====================================================
  // DOWNLOAD HIGH QUALITY CERTIFICATE
  // ====================================================

  async function download() {
    const node = printRef.current;

    if (
      !node ||
      busy ||
      draft
    ) {
      return;
    }

    setBusy("download");

    const originals = [];

    try {

      // ================================================
      // WAIT FOR FONTS
      // ================================================

      await document.fonts.ready;


      // ================================================
      // LOAD ALL IMAGES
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

            img.src = await embedImage(
              img.src
            );
          }

          await img.decode();

        } catch (err) {
          throw new Error(
            (
              img.alt ||
              "Certificate background"
            ) +
              " — " +
              err.message
          );
        }
      }


      // ================================================
      // CREATE PNG
      // ================================================

      const link =
        document.createElement("a");

      link.href =
        await htmlToImage.toPng(
          node,

          {
            width: 900,

            height: 1273,

            pixelRatio: 3,

            quality: 1,

            cacheBust: false,

            backgroundColor: "#ffffff",

            style: {
              transform: "none",

              transformOrigin: "top left",

              overflow: "hidden",

              margin: "0",
            },
          }
        );


      // ================================================
      // DOWNLOAD FILE
      // ================================================

      const safeName = (
        student.studentName ||
        "Student"
      ).replace(
        /[<>:"/\\|?*]/g,
        "_"
      );

      link.download =
        safeName + "_certificate.png";

      document.body.appendChild(link);

      link.click();

      link.remove();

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

      // RESTORE ORIGINAL IMAGES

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

  if (!student) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">

        <div className="text-center">

          <div className="mx-auto mb-4 h-12 w-12 animate-spin rounded-full border-4 border-blue-200 border-t-blue-600" />

          <p className="font-semibold text-gray-600">
            Loading beauty certificate...
          </p>

        </div>

      </div>
    );
  }


  // ====================================================
  // PREVIEW DATA
  // ====================================================

  const s = draft || student;

  const btn =
    "rounded-lg px-5 py-3 font-semibold text-white transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed ";


  // ====================================================
  // PAGE UI
  // ====================================================

  return (
    <div className="overflow-x-auto bg-slate-100 p-6">


      {/* ============================================= */}
      {/* ACTION BUTTONS */}
      {/* ============================================= */}

      <div className="mx-auto mb-5 flex max-w-[900px] flex-wrap gap-3 print:hidden">


        {/* DOWNLOAD CERTIFICATE */}

        <button
          className={
            btn +
            "bg-green-600 hover:bg-green-700"
          }

          disabled={!!busy || !!draft}

          onClick={download}
        >
          {busy === "download"
            ? "Downloading..."
            : "Download Certificate"}
        </button>


        {/* ADMIN EDIT BUTTON */}

        {admin && (
          <button
            className={
              btn +
              "bg-blue-600 hover:bg-blue-700"
            }

            disabled={!!busy}

            onClick={() =>
              setDraft(
                draft
                  ? null
                  : { ...student }
              )
            }
          >
            {draft
              ? "Cancel"
              : "Edit Certificate"}
          </button>
        )}


        {/* =========================================== */}
        {/* ADMIN EDIT PANEL */}
        {/* =========================================== */}

        {admin && draft && (
          <>

            <button
              className={
                btn +
                "bg-indigo-600 hover:bg-indigo-700"
              }

              disabled={!!busy}

              onClick={save}
            >
              {busy === "save"
                ? "Saving..."
                : "Save Changes"}
            </button>


            <div className="grid w-full gap-4 rounded-xl bg-white p-5 shadow-md sm:grid-cols-2">

              {Object.entries(fields).map(
                ([key, label]) => (

                  <label
                    key={key}

                    className="text-sm font-semibold text-black"
                  >

                    {label}


                    {/* RELATION TYPE */}

                    {key === "relationType" ? (

                      <select
                        className="mt-1 w-full rounded-lg border border-gray-300 bg-white p-3"

                        disabled={!!busy}

                        value={draft[key]}

                        onChange={(e) =>
                          setDraft({
                            ...draft,

                            [key]:
                              e.target.value,
                          })
                        }
                      >
                        {[
                          "S/O",
                          "D/O",
                          "W/O",
                        ].map((r) => (
                          <option
                            key={r}

                            value={r}
                          >
                            {r}
                          </option>
                        ))}
                      </select>

                    ) : (

                      <input
                        className="mt-1 w-full rounded-lg border border-gray-300 bg-white p-3 font-normal outline-none focus:border-indigo-500"

                        disabled={!!busy}

                        value={
                          draft[key] ?? ""
                        }

                        onChange={(e) =>
                          setDraft({
                            ...draft,

                            [key]:
                              e.target.value,
                          })
                        }
                      />

                    )}

                  </label>

                )
              )}

            </div>

          </>
        )}

      </div>


      {/* ============================================= */}
      {/* CERTIFICATE PREVIEW */}
      {/* ============================================= */}

      <div className="mx-auto w-[900px] bg-white shadow-xl">

        <CertificateFace
          printRef={printRef}

          student={s}

          photo={
            fileUrl(s.photoId)
          }

          signature={
            fileUrl(s.signatureId)
          }

          director={
            s.franchiseSignature
          }

          number={
            s.certificateNo
          }

          grade={
            s.grade ||
            gradeFor(Number(s.marks))
          }

          marks={
            s.marks
          }
        />

      </div>

    </div>
  );
}


// ======================================================
// ======================================================
// NEW BEAUTY CERTIFICATE DESIGN
// ALL ALIGNMENT CHANGES START HERE
// ======================================================
// ======================================================

function CertificateFace({
  printRef,

  student: s,

  photo,

  signature,

  director,

  number,

  grade,

  marks,
}) {

  // ====================================================
  // POSITION CONTROL
  // ====================================================

  const box = (
    left,
    top,
    width,
    height
  ) => ({
    position: "absolute",

    left,

    top,

    width,

    height,

    boxSizing: "border-box",
  });


  // ====================================================
  // AUTOMATIC FONT RESIZING
  // ====================================================

  function line(
    text,
    x,
    y,
    w,
    h,
    size,
    weight = 700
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

          justifyContent: "center",

          whiteSpace: "nowrap",

          fontWeight: weight,

          fontSize: size,

          lineHeight: 1.1,

          textAlign: "center",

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

            const width =
              el.getBoundingClientRect().width;

            // AUTO FIT LONG TEXT

            if (width > w) {
              el.style.fontSize =
                (size * (w - 1)) /
                  width +
                "px";
            }
          }}
        >
          {text}
        </span>

      </div>
    );
  }


  // ====================================================
  // IMAGE POSITION CONTROL
  // ====================================================

  function picture(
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

          backgroundColor: "white",

          ...style,
        }}
      />
    );
  }


  // ====================================================
  // STUDENT AND PARENT NAME
  // ====================================================

  const name = [
    s.studentName ||
      s.name,

    s.showFatherInCertificate &&
      s.fatherName &&
      (s.relationType || "S/O") +
        " " +
        s.fatherName,

    s.showMotherInCertificate &&
      s.motherName &&
      (s.relationType || "S/O") +
        " " +
        s.motherName,

  ]
    .filter(Boolean)
    .join(" ");


  // ====================================================
  // GRADE AND PERCENTAGE
  // EXAMPLE: B GRADE (69.00 %)
  // ====================================================

  const score =
    Number.parseFloat(marks);

  const result =
    Number.isFinite(score)
      ? grade +
        " GRADE   (" +
        score.toFixed(2) +
        " %)"
      : "";


  // ====================================================
  // CERTIFICATE TEMPLATE
  // ====================================================

  return (
    <div
      ref={printRef}

      style={{
        position: "relative",

        width: 900,

        minWidth: 900,

        height: 1273,

        overflow: "hidden",

        color: "#000000",

        backgroundColor: "#ffffff",

        fontFamily:
          "Arial, Helvetica, sans-serif",
      }}
    >


      {/* ============================================= */}
      {/* 1. BEAUTY CERTIFICATE BACKGROUND */}
      {/* ============================================= */}

      {picture(
        "/bnmi-designs/new/beauty-certificate.jpeg",

        "Certificate background",

        0,       // LEFT
        0,       // TOP

        900,     // WIDTH
        1273,    // HEIGHT

        {
          objectFit: "fill",
        }
      )}


      {/* ============================================= */}
      {/* 2. FRANCHISE LOGO - TOP CENTER */}
      {/* ============================================= */}

      {picture(
        s.logo,

        "Institute logo",

        381,     // LEFT
        42,      // TOP

        138,     // WIDTH
        138,     // HEIGHT

        {
          borderRadius: "50%",

          border: "3px solid white",

          objectFit: "contain",

          backgroundColor: "#ffffff",
        }
      )}


      {/* ============================================= */}
      {/* 3. INSTITUTE NAME */}
      {/* ============================================= */}

      {line(
        s.instituteName?.toUpperCase(),

        76,      // LEFT
        190,     // TOP

        748,     // WIDTH
        31,      // HEIGHT

        23,      // FONT SIZE
        700      // FONT WEIGHT
      )}


      {/* ============================================= */}
      {/* 4. INSTITUTE CITY */}
      {/* ============================================= */}

      {line(
        s.city?.toUpperCase(),

        90,      // LEFT
        222,     // TOP

        720,     // WIDTH
        29,      // HEIGHT

        22,      // FONT SIZE
        700      // FONT WEIGHT
      )}


      {/* ============================================= */}
      {/* 5. STUDENT PHOTO */}
      {/* ============================================= */}

      {picture(
        photo,

        "Student photograph",

        384,     // LEFT
        352,     // TOP

        132,     // WIDTH
        145,     // HEIGHT

        {
          border: "2px solid black",

          objectFit: "cover",

          objectPosition: "center top",

          backgroundColor: "#ffffff",
        }
      )}


      {/* ============================================= */}
      {/* 6. STUDENT SIGNATURE */}
      {/* ============================================= */}

      {picture(
        signature,

        "Student signature",

        371,     // LEFT
        500,     // TOP

        158,     // WIDTH
        49,      // HEIGHT

        {
          border: "2px solid black",

          padding: 1,

          objectFit: "contain",

          backgroundColor: "#ffffff",
        }
      )}


      {/* ============================================= */}
      {/* 7. VERIFICATION QR CODE */}
      {/* ============================================= */}

      {picture(
        s.qrCode,

        "Verification QR",

        651,     // LEFT
        385,     // TOP

        116,     // WIDTH
        116,     // HEIGHT

        {
          objectFit: "contain",

          backgroundColor: "#ffffff",
        }
      )}


      {/* ============================================= */}
      {/* 8. STUDENT NAME AND PARENT NAME */}
      {/* ============================================= */}

      {line(
        name,

        150,     // LEFT
        597,     // TOP

        592,     // WIDTH
        36,      // HEIGHT

        22,      // FONT SIZE
        700      // FONT WEIGHT
      )}


      {/* ============================================= */}
      {/* 9. GRADE AND PERCENTAGE */}
      {/* ============================================= */}

      {line(
        result,

        549,     // LEFT
        640,     // TOP

        198,     // WIDTH
        25,      // HEIGHT

        17,      // FONT SIZE
        700      // FONT WEIGHT
      )}


      {/* ============================================= */}
      {/* 10. COURSE NAME */}
      {/* ============================================= */}

      {line(
        s.course?.toUpperCase(),

        85,      // LEFT
        701,     // TOP

        730,     // WIDTH
        29,      // HEIGHT

        19,      // FONT SIZE
        700      // FONT WEIGHT
      )}


      {/* ============================================= */}
      {/* 11. COURSE DURATION */}
      {/* ============================================= */}

      {line(
        "(COURSE DURATION: " +
          (s.duration || "N/A") +
          ")",

        110,     // LEFT
        730,     // TOP

        680,     // WIDTH
        17,      // HEIGHT

        12,      // FONT SIZE
        500      // FONT WEIGHT
      )}


      {/* ============================================= */}
      {/* 12. COURSE PERIOD */}
      {/* ============================================= */}

      {line(
        "(COURSE PERIOD: " +
          (s.coursePeriod || "N/A") +
          ")",

        110,     // LEFT
        749,     // TOP

        680,     // WIDTH
        17,      // HEIGHT

        12,      // FONT SIZE
        500      // FONT WEIGHT
      )}


      {/* ============================================= */}
      {/* 13. FRANCHISE DIRECTOR SIGNATURE */}
      {/* ============================================= */}

      {picture(
        director,

        "Institute director signature",

        108,     // LEFT
        1050,    // TOP

        164,     // WIDTH
        57,      // HEIGHT

        {
          objectFit: "contain",

          backgroundColor: "#ffffff",
        }
      )}


      {/* ============================================= */}
      {/* 14. FRANCHISE OWNER NAME */}
      {/* ============================================= */}

      {line(
        s.ownerName,

        70,      // LEFT
        1133,    // TOP

        240,     // WIDTH
        21,      // HEIGHT

        13,      // FONT SIZE
        700      // FONT WEIGHT
      )}

{/* ====================================== */}
{/* ENROLLMENT NUMBER */}
{/* ====================================== */}

{s.enrollmentNumber && line(

  "Enrollment No. " + s.enrollmentNumber,

  306, // LEFT

  1035, // TOP

  288, // WIDTH

  21, // HEIGHT

  12 // FONT SIZE

)}


      {/* ============================================= */}
      {/* 15. CERTIFICATE NUMBER */}
      {/* ============================================= */}

      {line(
        "Certificate No : " +
          (
            number ||
            s.certificateNo ||
            ""
          ),

        311,     // LEFT
        1057,    // TOP

        278,     // WIDTH
        22,      // HEIGHT

        15,      // FONT SIZE
        700      // FONT WEIGHT
      )}


      {/* ============================================= */}
      {/* 16. DATE OF ISSUE */}
      {/* ============================================= */}

      {line(
        "Date Of Issue : " +
          (s.issueDate || "N/A"),

        311,     // LEFT
        1080,    // TOP

        278,     // WIDTH
        22,      // HEIGHT

        15,      // FONT SIZE
        700      // FONT WEIGHT
      )}

    </div>
  );
}