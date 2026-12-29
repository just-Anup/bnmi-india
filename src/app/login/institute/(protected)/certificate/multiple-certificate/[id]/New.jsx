"use client";

import {
  enrollmentNumber
} from "@/lib/enrollment.mjs";

import { useEffect, useRef, useState } from "react";
import { account, databases } from "@/lib/appwrite";
import { Query } from "appwrite";
import QRCode from "qrcode";
import { toBlob } from "html-to-image";

const DB = process.env.NEXT_PUBLIC_APPWRITE_DATABASE_ID;

const ADMIN = "bnmiindia123@gmail.com";

const fields = {
  studentName: "Student name",
  relationType: "Relation",
  fatherName: "Father's name",
  motherName: "Mother's name",
  course: "Course",
  duration: "Duration",
  coursePeriod: "Course period",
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
// FETCH ALL SUBJECT RESULTS
// ============================================

async function records(
  databases,
  collection,
  studentId
) {
  const rows = [];

  while (true) {
    const queries = [
      Query.equal("studentId", studentId),
      Query.limit(100),
    ];

    if (rows.length) {
      queries.push(
        Query.cursorAfter(rows.at(-1).$id)
      );
    }

    const { documents } =
      await databases.listDocuments(
        DB,
        collection,
        queries
      );

    rows.push(...documents);

    if (documents.length < 100) {
      return rows;
    }
  }
}

// ============================================
// PERCENTAGE AND GRADE CALCULATION
// ============================================

function resultFor(rows) {
  if (!rows.length) {
    throw new Error("No subject results found.");
  }

  let sum = 0;

  for (const row of rows) {
    const total = Number(row.total);

    if (
      row.total == null ||
      !String(row.total).trim() ||
      !Number.isFinite(total) ||
      total < 0 ||
      total > 100
    ) {
      throw new Error(
        "Check marks for " +
          (row.subject || row.$id)
      );
    }

    sum += total;
  }

  const p = Number(
    (sum / rows.length).toFixed(2)
  );

  const grade =
    p >= 85
      ? "A+"
      : p >= 70
      ? "A"
      : p >= 55
      ? "B"
      : p >= 40
      ? "C"
      : "F";

  return {
    marks: p,
    grade,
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
        "Image unavailable (" + res.status + ")"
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
    if (new URL(src).origin === location.origin) {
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
  approvedRecord: cert,
}) {
  const printRef = useRef(null);

  const [student, setStudent] = useState(null);
  const [draft, setDraft] = useState(null);
  const [admin, setAdmin] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  // ============================================
  // LOAD CERTIFICATE
  // ============================================

  useEffect(() => {
    let active = true;

    account
      .get()
      .then((user) => {
        if (active) {
          setAdmin(user.email === ADMIN);
        }
      })
      .catch(() => {});

    async function load() {
      setError("");
      setStudent(null);
      setDraft(null);

      if (
        !cert?.$id ||
        !cert.studentId ||
        cert.status !== "approved"
      ) {
        throw new Error(
          "An approved certificate is required."
        );
      }

      const id = cert.studentId;

      // SUBJECT RESULTS

      const result = resultFor(
        await records(
  databases,
          "student_subject_results",
          id
        )
      );

      // STUDENT DETAILS

      const a = await databases
        .getDocument(
          DB,
          "student_admissions",
          id
        )
        .catch(() => ({}));

      // FRANCHISE DETAILS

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

      // QR CODE

      const url =
        cert.verifyUrl ||
        "https://www.bnmiindia.org/beauty-verification/" +
          id;

      const qrCode =
        cert.qrCode ||
        (await QRCode.toDataURL(url, {
          width: 500,
          margin: 4,
        }));

      const flag = (value) =>
        String(value).toLowerCase() === "true";

      if (active) {
        setStudent({
          ...result,

          qrCode,

          enrollmentNumber: enrollmentNumber(cert.studentId),

          certificateNo: cert.certificateNo,

          studentName:
            a.studentName ||
            cert.studentName ||
            cert.name ||
            "",

          relationType:
            a.relationType ||
            cert.relationType ||
            "S/O",

          fatherName:
            a.fatherName ||
            cert.fatherName ||
            "",

          motherName:
            a.motherName ||
            cert.motherName ||
            "",

          showFatherInCertificate: flag(
            cert.showFatherInCertificate ??
              a.showFatherInCertificate
          ),

          showMotherInCertificate: flag(
            cert.showMotherInCertificate ??
              a.showMotherInCertificate
          ),

          course:
            cert.course ||
            a.courseName ||
            "",

          duration:
            cert.duration ||
            a.duration ||
            "",

          coursePeriod:
            cert.coursePeriod ||
            a.coursePeriod ||
            "",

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

          issueDate: String(
            cert.issueDate || ""
          ).replace(
            /^(\d{4})-(\d{2})-(\d{2}).*/,
            "$3-$2-$1"
          ),

          logo: fileUrl(
            f.logo || cert.logo
          ),

          ownerName:
            f.ownerName ||
            f.owner ||
            f.name ||
            cert.ownerName ||
            "",

          director: fileUrl(
            f.signature ||
              cert.franchiseSignature ||
              cert.signature
          ),

          photo: fileUrl(
            a.photoId || cert.photoId
          ),

          signature: fileUrl(
            a.signatureId || cert.signatureId
          ),
        });
      }
    }

    load().catch((err) => {
      if (active) {
        setError(err.message);
      }
    });

    return () => {
      active = false;
    };
  }, [cert]);

  // ============================================
  // SAVE CERTIFICATE CHANGES
  // ============================================

  async function save() {
    if (!admin || !draft || busy) return;

    setBusy("save");

    try {
      const {
        studentName,
        fatherName,
        motherName,
        instituteName,
        relationType,
        duration,
        coursePeriod,
        course,
        city,
        issueDate,
        grade,
        showFatherInCertificate,
        showMotherInCertificate,
      } = draft;

      const shared = {
        studentName,
        fatherName,
        motherName,
        instituteName,
      };

      const details = {
        ...shared,
        relationType,
        duration,
        coursePeriod,
      };

      const parents = {
        showFatherInCertificate,
        showMotherInCertificate,
      };

      // UPDATE CERTIFICATE

      await databases.updateDocument(
        DB,
        "certificates",
        cert.$id,
        {
          ...details,
          ...parents,
          course,
          city,
          issueDate,
          grade,
        }
      );

      // UPDATE STUDENT ADMISSION

      await databases.updateDocument(
        DB,
        "student_admissions",
        cert.studentId,
        {
          ...details,
          ...parents,
          courseName: course,
        }
      );

      // UPDATE EXAM AND SUBJECT DETAILS

      for (const [collection, values] of [
        [
          "exam_results",
          {
            ...details,
            courseName: course,
          },
        ],
        [
          "student_subject_results",
          {
            ...shared,
            course,
          },
        ],
      ]) {
        const rows = await records(
  databases,
          collection,
          cert.studentId
        );

        await Promise.all(
          rows.map((row) =>
            databases.updateDocument(
              DB,
              collection,
              row.$id,
              values
            )
          )
        );
      }

      setStudent(draft);
      setDraft(null);

      alert("Certificate saved.");
    } catch (err) {
      alert(
        "Save incomplete. Some records may have changed. " +
          err.message
      );
    } finally {
      setBusy("");
    }
  }

  // ============================================
  // DOWNLOAD HIGH QUALITY PNG
  // ============================================

  async function download() {
    const node = printRef.current;

    if (!node || busy || draft) return;

    setBusy("download");

    const originals = [];

    try {
      await document.fonts.ready;

      const images = Array.from(
        node.querySelectorAll("img")
      );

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

      images.forEach((img, index) => {
        originals.push([
          img,
          img.getAttribute("src"),
        ]);

        img.src = data[index];
      });

      await Promise.all(
        images.map((img) => img.decode())
      );

      const blob = await toBlob(node, {
        width: 900,
        height: 1273,
        pixelRatio: 3,
      });

      if (!blob?.size) {
        throw new Error("Empty PNG.");
      }

      const link = document.createElement("a");

      const url = URL.createObjectURL(blob);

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
      alert("Download failed. " + err.message);
    } finally {
      originals.forEach(([img, src]) => {
        img.setAttribute("src", src);
      });

      setBusy("");
    }
  }

  // ============================================
  // LOADING AND ERROR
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

  const s = draft || student;

  const btn =
    "rounded-lg px-5 py-3 text-white disabled:opacity-50 ";

  return (
    <div className="overflow-x-auto bg-slate-100 p-6">

      {/* DOWNLOAD AND EDIT BUTTONS */}

      <div className="mx-auto mb-5 flex max-w-[900px] flex-wrap gap-3 print:hidden">

        <button
          className={btn + "bg-green-700"}
          disabled={!!busy || !!draft}
          onClick={download}
        >
          {busy === "download"
            ? "Preparing PNG..."
            : "Download Certificate"}
        </button>

        {admin && (
          <button
            className={btn + "bg-blue-700"}
            disabled={!!busy}
            onClick={() =>
              setDraft(
                draft ? null : { ...student }
              )
            }
          >
            {draft
              ? "Cancel"
              : "Edit Certificate"}
          </button>
        )}

        {/* ADMIN EDIT PANEL */}

        {admin && draft && (
          <>
            <button
              className={btn + "bg-indigo-700"}
              disabled={!!busy}
              onClick={save}
            >
              {busy === "save"
                ? "Saving..."
                : "Save Changes"}
            </button>

            <div className="grid w-full gap-4 rounded-xl bg-white p-5 sm:grid-cols-2">

              {Object.entries(fields).map(
                ([key, label]) => (
                  <label
                    key={key}
                    className="text-sm font-semibold text-black"
                  >
                    {label}

                    <input
                      className="mt-1 w-full rounded border p-2 font-normal"
                      disabled={!!busy}
                      value={draft[key] ?? ""}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          [key]: e.target.value,
                        })
                      }
                    />
                  </label>
                )
              )}

            </div>
          </>
        )}

      </div>

      {/* CERTIFICATE */}

      <div className="mx-auto w-[900px] shadow-lg">

        <CertificateFace
          printRef={printRef}
          student={s}
          {...s}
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
  // AUTOMATIC TEXT SIZE ADJUSTMENT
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

            el.style.fontSize = size + "px";

            const width =
              el.getBoundingClientRect().width;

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
  // GRADE AND PERCENTAGE
  // ============================================

  const score = Number.parseFloat(marks);

  const result = Number.isFinite(score)
    ? grade +
      " GRADE   (" +
      score.toFixed(2) +
      " %)"
    : "";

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
        "/bnmi-designs/new/multiple-certificate.jpeg",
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
          GRADE AND PERCENTAGE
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