"use client";

import { useEffect, useRef, useState } from "react";
import { databases } from "@/lib/appwrite";
import { Query } from "appwrite";
import { toBlob } from "html-to-image";
import QRCode from "qrcode";

const DB =
  process.env.NEXT_PUBLIC_APPWRITE_DATABASE_ID;

const BG =
  "/bnmi-designs/new/semester-marksheet.jpeg";

const W = 900;
const H = 1273;

// ============================================
// DATE OF BIRTH FORMAT
// ============================================

function dob(value) {
  const text = String(value || "").trim();

  const match = text.match(
    /^(\d{4})-(\d{2})-(\d{2})/
  );

  return match
    ? [match[3], match[2], match[1]].join(".")
    : text.replace(/[-/]/g, ".");
}

// ============================================
// SUBJECT MARKS VALIDATION
// ============================================

function normalize(row) {
  const objective = Number(
    row.objective ?? row.theory ?? 0
  );

  const practical = Number(
    row.practical ?? 0
  );

  const total =
    Math.round(
      (objective + practical) * 100
    ) / 100;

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

// ============================================
// IMAGE CONVERSION FOR DOWNLOAD
// ============================================

async function imageData(src) {
  if (src.startsWith("data:")) {
    return src;
  }

  const url = new URL(
    src,
    location.href
  );

  async function read(path) {
    const res = await fetch(path, {
      signal: AbortSignal.timeout(15000),
    });

    if (!res.ok) {
      throw new Error(
        "HTTP " + res.status
      );
    }

    const blob = await res.blob();

    if (
      !blob.size ||
      !blob.type.startsWith("image/")
    ) {
      throw new Error("Invalid image");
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

  // TRY DIRECT IMAGE FIRST

  try {
    return await read(url.href);
  } catch (err) {
    if (url.origin === location.origin) {
      throw err;
    }

    // FALLBACK TO LOGO PROXY

    return read(
      "/api/logo-proxy?url=" +
        encodeURIComponent(url.href)
    );
  }
}

// ============================================
// LOAD FIRST WORKING IMAGE
// ============================================

async function firstImage(...sources) {
  for (const src of new Set(sources)) {
    if (
      typeof src !== "string" ||
      !src.trim()
    ) {
      continue;
    }

    try {
      const img = new Image();

      img.src = await imageData(
        src.trim()
      );

      await img.decode();

      return img.src;
    } catch (err) {
      console.warn(
        "Trying next image",
        err.message
      );
    }
  }

  return "";
}

// ============================================
// LOAD SEMESTER MARKSHEET DATA
// ============================================

async function load(c) {
  const id = c?.studentId;

  const sem = Number(
    c?.semesterNumber
  );

  if (
    !id ||
    !Number.isInteger(sem) ||
    sem < 1
  ) {
    throw new Error(
      "Select an approved semester."
    );
  }

  // ============================================
  // STUDENT AND SEMESTER RESULT
  // ============================================

  const [a, results] = await Promise.all([
    databases.getDocument(
      DB,
      "student_admissions",
      id
    ),

    databases.listDocuments(
      DB,
      "exam_results",
      [
        Query.equal("studentId", id),

        Query.equal(
          "semesterNumber",
          sem
        ),

        Query.equal(
          "resultStatus",
          "Approved"
        ),

        Query.limit(2),
      ]
    ),
  ]);

  if (!results.documents.length) {
    throw new Error(
      "No approved result for semester " +
        sem
    );
  }

  const r =
    results.documents.length === 1
      ? results.documents[0]
      : results.documents.find(
          (doc) => doc.$id === c.resultId
        );

  if (!r) {
    throw new Error(
      "Multiple approved results found for semester " +
        sem
    );
  }

  // ============================================
  // PARSE SUBJECT MARKS
  // ============================================

  const raw =
    typeof r.marksArray === "string"
      ? JSON.parse(
          r.marksArray || "[]"
        )
      : r.marksArray;

  if (
    !Array.isArray(raw) ||
    !raw.length
  ) {
    throw new Error(
      "No subject marks found."
    );
  }

  const rows = raw.map(normalize);

  // ============================================
  // FRANCHISE DETAILS
  // ============================================

  let f = {};

  const email = (
    c.franchiseEmail ||
    a.franchiseEmail ||
    ""
  ).trim();

  if (email) {
    const res = await databases
      .listDocuments(
        DB,
        "franchise_approved",
        [
          Query.equal(
            "email",
            email
          ),

          Query.limit(1),
        ]
      )
      .catch(() => null);

    f = res?.documents[0] || {};
  }

  // ============================================
  // SEMESTER VERIFICATION QR
  // ============================================

  const url =
    "https://www.bnmiindia.org/beauty-verification/" +
    encodeURIComponent(id) +
    "?semester=" +
    sem;

  // ============================================
  // FRANCHISE SIGNATURE, LOGO AND QR
  // ============================================

  const [signature, logo, qr] =
    await Promise.all([

      firstImage(
        f.signature,
        f.franchiseSignature,
        c.franchiseSignature,
        a.franchiseSignature
      ),

      firstImage(
        f.logo,
        c.logo,
        a.logo
      ),

      QRCode.toDataURL(url, {
        width: 500,
        margin: 4,
      }),
    ]);

  // ============================================
  // STUDENT AND PARENT DETAILS
  // ============================================

  const name =
    a.studentName ||
    c.studentName ||
    "";

  const father =
    a.fatherName ||
    c.fatherName ||
    "";

  const mother =
    a.motherName ||
    c.motherName ||
    "";

  const relation =
    c.relationType ||
    a.relationType ||
    "S/O";

  const yes = (value) =>
    String(value).toLowerCase() === "true";

  const title = [
    name,

    yes(
      c.showFatherInCertificate ??
        a.showFatherInCertificate ??
        true
    ) &&
      father &&
      relation + " " + father,

    yes(
      c.showMotherInCertificate ??
        a.showMotherInCertificate
    ) &&
      mother &&
      relation + " " + mother,
  ]
    .filter(Boolean)
    .join(" ")
    .toUpperCase();

  // ============================================
  // FINAL MARKSHEET DATA
  // ============================================

  return {
    sem,
    name,
    title,
    father,
    mother,
    rows,
    signature,
    logo,
    qr,

    // SEMESTER RESULT

    grade: r.grade || "",

    percentage: r.percentage,

    // INSTITUTE DETAILS

    institute:
      a.instituteName ||
      c.instituteName ||
      f.instituteName ||
      "",

    city:
      c.city ||
      f.city ||
      a.city ||
      "",

    // COURSE DETAILS

    course:
      a.course ||
      a.courseName ||
      c.course ||
      "",

    birth: dob(
      a.dob || c.dob
    ),

    period:
      c.coursePeriod ||
      a.coursePeriod ||
      c.duration ||
      a.duration ||
      "",

    // MARKSHEET NUMBER

    number:
      r.marksheetNo ||
      c.marksheetNo ||
      c.certificateNo ||
      "",

    // FRANCHISE OWNER NAME

    owner:
      c.ownerName ||
      f.ownerName ||
      f.owner ||
      f.name ||
      a.ownerName ||
      a.franchiseOwnerName ||
      "",
  };
}

// ============================================
// MAIN SEMESTER MARKSHEET PAGE
// ============================================

export default function PrintMarksheetSemester({
  approvedRecord,
}) {
  const sheet = useRef(null);

  const [data, setData] =
    useState(null);

  const [busy, setBusy] =
    useState(false);

  const [error, setError] =
    useState("");

  const [retry, setRetry] =
    useState(0);

  // ============================================
  // LOAD SELECTED SEMESTER
  // ============================================

  useEffect(() => {
    let active = true;

    setData(null);

    setError("");

    load(approvedRecord)
      .then((result) => {
        if (active) {
          setData(result);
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
  }, [approvedRecord, retry]);

  // ============================================
  // DOWNLOAD HIGH QUALITY MARKSHEET
  // ============================================

  async function download() {
    const node = sheet.current;

    if (
      !node ||
      !data?.signature ||
      busy
    ) {
      return;
    }

    setBusy(true);

    try {
      // WAIT FOR FONTS

      await document.fonts.ready;

      // WAIT FOR ALL IMAGES

      await Promise.all(
        Array.from(
          node.querySelectorAll("img"),
          (img) => img.decode()
        )
      );

      // GENERATE HIGH QUALITY PNG

      const blob = await toBlob(node, {
        width: W,
        height: H,
        pixelRatio: 4,
        backgroundColor: "#ffffff",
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
        (data.name || "Student")
          .replace(/[<>:"/\\|?*]/g, "_") +
        "_Semester_" +
        data.sem +
        "_Marksheet.png";

      document.body.appendChild(link);

      link.click();

      link.remove();

      setTimeout(() => {
        URL.revokeObjectURL(url);
      }, 30000);
    } catch (err) {
      alert(
        "Download failed. " +
          err.message
      );
    } finally {
      setBusy(false);
    }
  }

  // ============================================
  // LOADING
  // ============================================

  if (!data && !error) {
    return (
      <p className="p-8">
        Loading marksheet...
      </p>
    );
  }

  return (
    <div className="overflow-x-auto bg-slate-100 p-6">

      {/* ======================================
          DOWNLOAD BUTTON
      ====================================== */}

      <div className="mx-auto mb-4 max-w-[900px] print:hidden">

        <button
          disabled={
            busy || !data?.signature
          }
          onClick={download}
          className="rounded-lg bg-green-700 px-5 py-3 text-white disabled:opacity-50"
        >
          {busy
            ? "Preparing PNG..."
            : "Download Marksheet"}
        </button>

        {/* ======================================
            SIGNATURE ERROR
        ====================================== */}

        {!data?.signature && (
          <p
            role="alert"
            className="mt-3 text-red-700"
          >
            {error ||
              "Franchise signature unavailable. Check the franchise signature before downloading."}

            <button
              className="ml-3 underline"
              onClick={() =>
                setRetry((n) => n + 1)
              }
            >
              Retry
            </button>
          </p>
        )}

      </div>

      {/* ======================================
          MARKSHEET PREVIEW
      ====================================== */}

      {data && (
        <Marksheet
          data={data}
          sheet={sheet}
        />
      )}

    </div>
  );
}

// ============================================
// POSITION HELPER
// ============================================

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

// ============================================
// IMAGE POSITION HELPER
// ============================================

function image(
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
        ...style,
      }}
    />
  ) : null;
}

// ============================================
// TEXT POSITION AND AUTO FONT SIZE
// ============================================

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
        ...box(x, y, w, h),

        display: "flex",

        alignItems: "center",

        justifyContent: left
          ? "flex-start"
          : "center",

        whiteSpace: "nowrap",

        fontWeight: weight,

        fontSize: size,

        lineHeight: 1.1,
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

// ============================================
// MARKSHEET DESIGN AND ALIGNMENT
// ============================================

function Marksheet({
  data: d,
  sheet,
}) {

  // ============================================
  // TOTAL MARKS
  // ============================================

  const count = d.rows.length;

  const total =
    Math.round(
      d.rows.reduce(
        (sum, row) =>
          sum + row.total,
        0
      ) * 100
    ) / 100;

  const max = count * 100;

  // ============================================
  // SEMESTER PERCENTAGE
  // ============================================

  const saved = String(
    d.percentage ?? ""
  )
    .replace("%", "")
    .trim();

  const percent = (
    saved &&
    Number.isFinite(Number(saved))
      ? Number(saved)
      : total / count
  ).toFixed(2);

  // ============================================
  // OBJECTIVE TOTAL
  // ============================================

  const objective = Number(
    d.rows
      .reduce(
        (sum, row) =>
          sum + row.objective,
        0
      )
      .toFixed(2)
  );

  // ============================================
  // PRACTICAL TOTAL
  // ============================================

  const practical = Number(
    (total - objective).toFixed(2)
  );

  // ============================================
  // AUTOMATIC SUBJECT ROW SPACING
  // ============================================

  const step = Math.min(
    27.1,
    290 / count
  );

  const first =
    792 -
    ((count - 1) * step) / 2;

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

      {/* ======================================
          MARKSHEET BACKGROUND
      ====================================== */}

      {image(
        BG,
        "Marksheet background",
        0,
        0,
        W,
        H,
        {
          objectFit: "fill",
        }
      )}

      {/* ======================================
          FRANCHISE LOGO
      ====================================== */}

      {image(
        d.logo,
        "Institute logo",
        401,
        35,
        98,
        98,
        {
          borderRadius: "50%",
        }
      )}

      {/* ======================================
          INSTITUTE NAME - TOP
      ====================================== */}

      {line(
        d.institute.toUpperCase(),
        173,
        135,
        554,
        29,
        23
      )}

      {/* ======================================
          INSTITUTE CITY
      ====================================== */}

      {line(
        d.city.toUpperCase(),
        185,
        165,
        530,
        26,
        22
      )}

      {/* ======================================
          VERIFICATION QR CODE
      ====================================== */}

      {image(
        d.qr,
        "Verification QR",
        709,
        180,
        112,
        112
      )}

      {/* ======================================
          STUDENT NAME WITH PARENT NAME
      ====================================== */}

      {line(
        d.title,
        192,
        338,
        516,
        41,
        25
      )}

      {/* ======================================
          COURSE NAME
      ====================================== */}

      {line(
        d.course.toUpperCase(),
        88,
        439,
        724,
        31,
        17
      )}

      {/* ======================================
          FATHER NAME
      ====================================== */}

      {line(
        d.father,
        189,
        484,
        360,
        21,
        14,
        400,
        true
      )}

      {/* ======================================
          MARKSHEET NUMBER
      ====================================== */}

      {line(
        d.number,
        189,
        510,
        360,
        21,
        14,
        400,
        true
      )}

      {/* ======================================
          INSTITUTE NAME - DETAILS
      ====================================== */}

      {line(
        d.institute,
        189,
        536,
        360,
        21,
        14,
        400,
        true
      )}

      {/* ======================================
          MOTHER NAME
      ====================================== */}

      {line(
        d.mother,
        684,
        484,
        180,
        21,
        14,
        400,
        true
      )}

      {/* ======================================
          COURSE PERIOD
      ====================================== */}

      {line(
        d.period,
        684,
        510,
        180,
        21,
        14,
        400,
        true
      )}

      {/* ======================================
          DATE OF BIRTH
      ====================================== */}

      {line(
        d.birth,
        684,
        536,
        180,
        21,
        14,
        400,
        true
      )}

      {/* ======================================
          SUBJECT MARKS TABLE
      ====================================== */}

      {d.rows.map((row, index) => {
        const y =
          first +
          index * step -
          step / 2;

        return (
          <div key={index}>

            {/* SUBJECT NAME */}

            {line(
              index +
                1 +
                ") " +
                row.subject,
              77,
              y,
              385,
              step,
              font,
              700,
              true
            )}

            {/* OBJECTIVE OUT OF */}

            {line(
              50,
              472,
              y,
              55,
              step,
              font
            )}

            {/* OBJECTIVE SCORED */}

            {line(
              row.objective,
              530,
              y,
              57,
              step,
              font
            )}

            {/* PRACTICAL OUT OF */}

            {line(
              50,
              590,
              y,
              52,
              step,
              font
            )}

            {/* PRACTICAL SCORED */}

            {line(
              row.practical,
              645,
              y,
              58,
              step,
              font
            )}

            {/* TOTAL OUT OF */}

            {line(
              100,
              706,
              y,
              62,
              step,
              font
            )}

            {/* TOTAL SCORED */}

            {line(
              row.total,
              771,
              y,
              66,
              step,
              font
            )}

          </div>
        );
      })}

      {/* ======================================
          OBJECTIVE TOTAL
      ====================================== */}

      {line(
        "Objective : " +
          objective +
          " / " +
          count * 50,
        95,
        948,
        225,
        41,
        15
      )}

      {/* ======================================
          PRACTICAL TOTAL
      ====================================== */}

      {line(
        "Practical : " +
          practical +
          " / " +
          count * 50,
        332,
        948,
        225,
        41,
        15
      )}

      {/* ======================================
          GRAND TOTAL
      ====================================== */}

      {line(
        "Total : " + total,
        682,
        948,
        150,
        41,
        21
      )}

      {/* ======================================
          PERCENTAGE
      ====================================== */}

      {line(
        "Percentage : " +
          percent +
          "%",
        151,
        992,
        158,
        30,
        14
      )}

      {/* ======================================
          GRADE
      ====================================== */}

      {line(
        "Grade : " +
          (d.grade || "—"),
        312,
        992,
        78,
        30,
        14
      )}

      {/* ======================================
          TOTAL MARKS
      ====================================== */}

      {line(
        "Total Marks : " +
          total +
          " / " +
          max,
        399,
        992,
        189,
        30,
        14
      )}

      {/* ======================================
          SEMESTER NUMBER
      ====================================== */}

      {line(
        "Semester : " + d.sem,
        612,
        992,
        130,
        30,
        14
      )}

      {/* ======================================
          FRANCHISE DIRECTOR SIGNATURE
      ====================================== */}

      {image(
        d.signature,
        "Franchise signature",
        55,
        1143,
        166,
        49
      )}

      {/* ======================================
          FRANCHISE DIRECTOR NAME
      ====================================== */}

      {line(
        d.owner,
        45,
        1193,
        197,
        21,
        13
      )}

    </div>
  );
}