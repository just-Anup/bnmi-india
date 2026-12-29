"use client";

import {
  enrollmentNumber
} from "@/lib/enrollment.mjs";

import { useEffect, useRef, useState } from "react";
import { databases } from "@/lib/appwrite";
import { Query } from "appwrite";
import QRCode from "qrcode";
import { toBlob } from "html-to-image";

const DB =
  process.env.NEXT_PUBLIC_APPWRITE_DATABASE_ID;

// ============================================
// EDITABLE FIELDS
// ============================================

const fields = {
  studentName: "Student name",
  fatherName: "Father's name",
  motherName: "Mother's name",
  course: "Course name",
  duration: "Duration",
  coursePeriod: "Course period",
  grade: "Grade",
  marks: "Percentage",
  instituteName: "Institute name",
  city: "City",
  issueDate: "Issue date",
};

// ============================================
// APPWRITE IMAGE URL
// ============================================

function fileUrl(id) {
  if (!id || /^(https?:|data:|\/)/i.test(id)) {
    return id;
  }

  return (
    process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT +
    "/storage/buckets/6986e8a4001925504f6b/files/" +
    encodeURIComponent(id) +
    "/view?project=" +
    process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID
  );
}

// ============================================
// SELECT FIRST AVAILABLE VALUE
// ============================================

function first(...values) {
  return (
    values.find(
      (value) =>
        value != null &&
        String(value).trim() !== ""
    ) ?? ""
  );
}

// ============================================
// LOAD CERTIFICATE DETAILS
// ============================================

async function load(cert) {
  if (!cert?.studentId) {
    throw new Error(
      "Missing approved student record."
    );
  }

  const id = cert.studentId;

  // ============================================
  // STUDENT DETAILS
  // ============================================

  const a = await databases
    .getDocument(
      DB,
      "student_admissions",
      id
    )
    .catch(() => ({}));

  // ============================================
  // FRANCHISE DETAILS
  // ============================================

  const email =
    cert.franchiseEmail ||
    a.franchiseEmail;

  let f = {};

  if (email) {
    const res = await databases
      .listDocuments(
        DB,
        "franchise_approved",
        [
          Query.equal("email", email),
          Query.limit(1),
        ]
      )
      .catch(() => null);

    f = res?.documents[0] || {};
  }

  // ============================================
  // QR CODE
  // ============================================

  const url =
    cert.verifyUrl ||
    "https://www.bnmiindia.org/beauty-verification/" +
      id;

  const flag = (value) =>
    String(value).toLowerCase() === "true";

  // ============================================
  // FINAL CERTIFICATE DATA
  // ============================================

  return {
    studentName:
      cert.studentName ||
      a.studentName ||
      cert.name ||
      "",

    relationType:
      cert.relationType ||
      a.relationType ||
      "S/O",

    fatherName:
      cert.fatherName ||
      a.fatherName ||
      "",

    motherName:
      cert.motherName ||
      a.motherName ||
      "",

    showFatherInCertificate: flag(
      cert.showFatherInCertificate ??
        a.showFatherInCertificate
    ),

    showMotherInCertificate: flag(
      cert.showMotherInCertificate ??
        a.showMotherInCertificate
    ),

    // COURSE DETAILS

    course:
      cert.course ||
      a.courseDisplayName ||
      a.courseName ||
      "",

    duration:
      cert.duration ||
      a.courseDuration ||
      a.duration ||
      "",

    coursePeriod:
      cert.coursePeriod ||
      a.coursePeriod ||
      "",

    // SEMESTER OVERALL PERCENTAGE

    marks: first(
      cert.overallPercentage,
      cert.percentage,
      cert.marks
    ),

    // SEMESTER OVERALL GRADE

    grade: first(
      cert.overallGrade,
      cert.grade
    ),

    // INSTITUTE DETAILS

    instituteName:
      cert.instituteName ||
      a.instituteName ||
      f.instituteName ||
      "",

    city:
      cert.city ||
      f.city ||
      f.address ||
      "",

    ownerName:
      cert.ownerName ||
      f.ownerName ||
      f.owner ||
      f.name ||
      "",

      enrollmentNumber: enrollmentNumber(cert.studentId),


    // CERTIFICATE DETAILS

    certificateNo:
      cert.certificateNo || "",

    issueDate: String(
      cert.issueDate || ""
    ).replace(
      /^(\d{4})-(\d{2})-(\d{2}).*/,
      "$3-$2-$1"
    ),

    // FRANCHISE LOGO

    logo: fileUrl(
      f.logo || cert.logo
    ),

    // STUDENT PHOTO

    photo: fileUrl(
      cert.photoId || a.photoId
    ),

    // STUDENT SIGNATURE

    signature: fileUrl(
      cert.signatureId || a.signatureId
    ),

    // FRANCHISE SIGNATURE

    director: fileUrl(
      f.signature ||
        cert.franchiseSignature ||
        cert.signature
    ),

    // QR IMAGE

    qrCode:
      cert.qrCode ||
      (await QRCode.toDataURL(url, {
        width: 500,
        margin: 4,
      })),
  };
}

// ============================================
// IMAGE CONVERSION FOR DOWNLOAD
// ============================================

async function embed(src) {
  if (src.startsWith("data:")) {
    return src;
  }

  async function read(url) {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(15000),
    });

    const blob = await res.blob();

    if (
      !res.ok ||
      !blob.size ||
      !blob.type.startsWith("image/")
    ) {
      throw new Error(
        "Image unavailable (" +
          res.status +
          ")"
      );
    }

    return new Promise((resolve, reject) => {
      const reader = new FileReader();

      reader.onload = () =>
        resolve(reader.result);

      reader.onerror = () =>
        reject(reader.error);

      reader.readAsDataURL(blob);
    });
  }

  try {
    return await read(src);
  } catch (err) {
    if (
      new URL(src).origin === location.origin
    ) {
      throw err;
    }

    return read(
      "/api/logo-proxy?url=" +
        encodeURIComponent(src)
    );
  }
}

// ============================================
// MAIN CERTIFICATE PAGE
// ============================================

export default function PrintCertificate({
  approvedRecord,
}) {
  const printRef = useRef(null);

  const [student, setStudent] =
    useState(null);

  const [editing, setEditing] =
    useState(false);

  const [busy, setBusy] =
    useState(false);

  const [error, setError] =
    useState("");

  // ============================================
  // LOAD APPROVED SEMESTER CERTIFICATE
  // ============================================

  useEffect(() => {
    let active = true;

    setStudent(null);
    setEditing(false);
    setError("");

    load(approvedRecord)
      .then((data) => {
        if (active) {
          setStudent(data);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err.message);
        }
      });

    return () => {
      active = false;
    };
  }, [approvedRecord]);

  // ============================================
  // DOWNLOAD HIGH QUALITY CERTIFICATE
  // ============================================

  async function download() {
    const node = printRef.current;

    if (!node || busy) return;

    setBusy(true);

    const originals = [];

    try {
      await document.fonts.ready;

      const images = Array.from(
        node.querySelectorAll("img")
      );

      // CONVERT ALL IMAGES TO BASE64

      const data = await Promise.all(
        images.map(async (img) => {
          try {
            return await embed(img.src);
          } catch (err) {
            throw new Error(
              (img.alt || "Template") +
                " - " +
                err.message
            );
          }
        })
      );

      // REPLACE TEMPORARILY

      images.forEach((img, index) => {
        originals.push([
          img,
          img.getAttribute("src"),
        ]);

        img.src = data[index];
      });

      // WAIT FOR ALL IMAGES

      await Promise.all(
        images.map((img) => img.decode())
      );

      // GENERATE PNG

      const blob = await toBlob(node, {
        width: 900,
        height: 1273,
        pixelRatio: 3,
      });

      if (!blob?.size) {
        throw new Error("Empty PNG.");
      }

      const link =
        document.createElement("a");

      const url =
        URL.createObjectURL(blob);

      link.href = url;

      link.download =
        (student.studentName || "Student")
          .replace(/[<>:"/\\|?*]/g, "_") +
        "_certificate.png";

      document.body.appendChild(link);

      link.click();

      link.remove();

      setTimeout(() => {
        URL.revokeObjectURL(url);
      }, 30000);
    } catch (err) {
      alert(
        "Download failed. " + err.message
      );
    } finally {
      // RESTORE ORIGINAL IMAGES

      originals.forEach(([img, src]) => {
        img.setAttribute("src", src);
      });

      setBusy(false);
    }
  }

  // ============================================
  // ERROR AND LOADING
  // ============================================

  if (error) {
    return (
      <p className="p-8 text-red-700">
        {error}
      </p>
    );
  }

  if (!student) {
    return (
      <p className="p-8">
        Loading certificate...
      </p>
    );
  }

  return (
    <div className="overflow-x-auto bg-slate-100 p-6">

      {/* ======================================
          DOWNLOAD AND EDIT BUTTONS
      ====================================== */}

      <div className="mx-auto mb-5 max-w-[900px] print:hidden">

        <button
          disabled={busy}
          onClick={download}
          className="mr-3 rounded-lg bg-green-700 px-5 py-3 text-white"
        >
          {busy
            ? "Preparing PNG..."
            : "Download Certificate"}
        </button>

        <button
          disabled={busy}
          onClick={() =>
            setEditing(!editing)
          }
          className="rounded-lg bg-blue-700 px-5 py-3 text-white"
        >
          {editing
            ? "Close Edit"
            : "Edit Certificate"}
        </button>

        {/* ======================================
            EDIT PANEL
        ====================================== */}

        {editing && (
          <div className="mt-4 grid gap-4 rounded-lg bg-white p-4 text-black sm:grid-cols-2">

            <p className="sm:col-span-2">
              Edits apply to this preview and
              download only.
            </p>

            {Object.entries(fields).map(
              ([key, label]) => (
                <label key={key}>

                  {label}

                  <input
                    className="mt-1 w-full rounded border p-2"
                    disabled={busy}
                    value={student[key] ?? ""}
                    onChange={(e) =>
                      setStudent({
                        ...student,
                        [key]: e.target.value,
                      })
                    }
                  />

                </label>
              )
            )}

          </div>
        )}

      </div>

      {/* ======================================
          CERTIFICATE PREVIEW
      ====================================== */}

      <div className="mx-auto w-[900px] shadow-lg">

        <CertificateFace
          printRef={printRef}
          student={student}
          {...student}
        />

      </div>

    </div>
  );
}

// ============================================
// CERTIFICATE DESIGN AND ALIGNMENT
// ============================================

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

  // ============================================
  // POSITION HELPER
  // ============================================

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

  // ============================================
  // AUTOMATIC FONT SIZE ADJUSTMENT
  // ============================================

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
          ...box(x, y, w, h),
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          whiteSpace: "nowrap",
          fontWeight: weight,
          fontSize: size,
          lineHeight: 1.1,
          textAlign: "center",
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
              el.getBoundingClientRect()
                .width;

            if (width > w) {
              el.style.fontSize =
                (size * (w - 1)) / width +
                "px";
            }
          }}
        >
          {text}
        </span>

      </div>
    );
  }

  // ============================================
  // IMAGE POSITION HELPER
  // ============================================

  function picture(
    src,
    alt,
    x,
    y,
    w,
    h,
    style = {}
  ) {
    return src ? (
      <img
        src={src}
        alt={alt}
        style={{
          ...box(x, y, w, h),
          display: "block",
          objectFit: "contain",
          backgroundColor: "white",
          ...style,
        }}
      />
    ) : null;
  }

  // ============================================
  // STUDENT AND PARENT NAME
  // ============================================

  const name = [
    s.studentName || s.name,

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

  // ============================================
  // SEMESTER OVERALL GRADE AND PERCENTAGE
  // ============================================

  const score = Number.parseFloat(marks);

  const result = [
    grade &&
      String(grade).replace(
        /\s+grade$/i,
        ""
      ) +
        " GRADE",

    Number.isFinite(score) &&
      "(" + score.toFixed(2) + " %)",
  ]
    .filter(Boolean)
    .join("  ");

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

      {/* ======================================
          CERTIFICATE BACKGROUND
      ====================================== */}

      {picture(
        "/bnmi-designs/new/semester-certificate.jpeg",
        "",
        0,
        0,
        900,
        1273,
        {
          objectFit: "fill",
        }
      )}

      {/* ======================================
          FRANCHISE LOGO - TOP CENTER
      ====================================== */}

      {picture(
        s.logo,
        "Institute logo",
        381,
        42,
        138,
        138,
        {
          borderRadius: "50%",
          border: "3px solid white",
        }
      )}

      {/* ======================================
          INSTITUTE NAME
      ====================================== */}

      {line(
        s.instituteName?.toUpperCase(),
        76,
        190,
        748,
        31,
        23
      )}

      {/* ======================================
          INSTITUTE CITY
      ====================================== */}

      {line(
        s.city?.toUpperCase(),
        90,
        222,
        720,
        29,
        22
      )}

      {/* ======================================
          STUDENT PHOTO
      ====================================== */}

      {picture(
        photo,
        "Student",
        384,
        352,
        132,
        145,
        {
          border: "2px solid black",
          objectFit: "cover",
          objectPosition: "center top",
        }
      )}

      {/* ======================================
          STUDENT SIGNATURE
      ====================================== */}

      {picture(
        signature,
        "Student signature",
        371,
        500,
        158,
        49,
        {
          border: "2px solid black",
          padding: 1,
        }
      )}

      {/* ======================================
          QR CODE
      ====================================== */}

      {picture(
        s.qrCode,
        "Verification QR",
        651,
        385,
        116,
        116
      )}

      {/* ======================================
          STUDENT NAME WITH PARENT NAME
      ====================================== */}

      {line(
        name,
        150,
        597,
        592,
        36,
        22
      )}

      {/* ======================================
          OVERALL GRADE AND PERCENTAGE
      ====================================== */}

      {line(
        result,
        549,
        640,
        198,
        25,
        17
      )}

      {/* ======================================
          COURSE NAME
      ====================================== */}

      {line(
        s.course?.toUpperCase(),
        85,
        701,
        730,
        29,
        19
      )}

      {/* ======================================
          COURSE DURATION
      ====================================== */}

      {line(
        "(COURSE DURATION: " +
          (s.duration || "N/A") +
          ")",
        110,
        730,
        680,
        17,
        12,
        500
      )}

      {/* ======================================
          COURSE PERIOD
      ====================================== */}

      {line(
        "(COURSE PERIOD: " +
          (s.coursePeriod || "N/A") +
          ")",
        110,
        749,
        680,
        17,
        12,
        500
      )}

      {/* ======================================
          FRANCHISE DIRECTOR SIGNATURE
      ====================================== */}

   {picture(
  director,
  "Institute director signature",

  108,    // LEFT
  1050,   // TOP
  164,    // WIDTH
  57,     // HEIGHT

  {
    objectFit: "contain",
    backgroundColor: "transparent",
  }
)}
      {/* ======================================
          FRANCHISE DIRECTOR NAME
      ====================================== */}

      {line(
        s.ownerName,
        70,
        1133,
        240,
        21,
        13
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


      {/* ======================================
          CERTIFICATE NUMBER
      ====================================== */}

      {line(
        "Certificate No : " +
          (number ||
            s.certificateNo ||
            ""),
        311,
        1057,
        278,
        22,
        15
      )}

      {/* ======================================
          DATE OF ISSUE
      ====================================== */}

      {line(
        "Date Of Issue : " +
          (s.issueDate || "N/A"),
        311,
        1080,
        278,
        22,
        15
      )}

    </div>
  );
}