import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const admin = "src/app/admin/dashboard";

const base =
  "src/app/login/institute/(protected)/certificate";

const lib = "src/lib/bnmi-designs";

const changes = new Map();

const read = (file) =>
  fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n");

// ============================================
// FILE MANAGEMENT
// ============================================

function add(file, content) {
  if (fs.existsSync(file)) {
    throw Error(
      "Already exists, stopping to protect edits: " + file
    );
  }

  changes.set(file, content);
}

function edit(file, transform) {
  console.log("Checking " + file);

  const before = read(file);

  const after = transform(before);

  if (before === after) {
    throw Error("No change: " + file);
  }

  changes.set(file, after);
}

function once(source, pattern, replacement) {
  const matches = source.match(
    new RegExp(pattern.source, "g")
  );

  if (matches?.length !== 1) {
    throw Error(
      "Expected one match for " +
        pattern +
        ". Check this project version."
    );
  }

  return source.replace(pattern, () => replacement);
}

// ============================================
// 1. CERTIFICATE DESIGN LOGIC
// ============================================

add(
  lib + "/designs.mjs",
  `
export function design(value) {
  if (!value || value === "old") return "old";

  if (value === "new") return "new";

  throw new Error(
    "Unknown certificate design. Check the Appwrite record."
  );
}

function semesterKey(n) {
  const number = Number(n);

  if (!Number.isSafeInteger(number) || number < 1) {
    throw new Error("Invalid semester.");
  }

  return String(number);
}

// ============================================
// GET PREVIOUS SEMESTER DESIGNS
// ============================================

export function historyOf(cert) {
  const history = JSON.parse(
    cert.semesterDesigns || "{}"
  );

  if (
    !history ||
    Array.isArray(history) ||
    typeof history !== "object"
  ) {
    throw new Error(
      "Invalid semester design history."
    );
  }

  for (const key of Object.keys(history)) {
    if (
      key !== semesterKey(key) ||
      !history[key]?.design
    ) {
      throw new Error("Invalid design entry.");
    }

    design(history[key].design);
  }

  // Existing approved semesters use OLD
  for (
    const n of String(cert.approvedSemesters || "")
      .split(",")
      .filter(x => x.trim())
  ) {
    history[semesterKey(n)] ??= {
      design: "old"
    };
  }

  if (
    cert.status === "approved" &&
    cert.semesterNumber &&
    !Object.keys(history).length
  ) {
    history[semesterKey(cert.semesterNumber)] = {
      design: design(cert.certificateDesign)
    };
  }

  return history;
}

// ============================================
// SAVE DESIGN DURING ADMIN APPROVAL
// ============================================

export function approvalFields(
  cert,
  preference,
  average
) {
  if (cert.status !== "pending") {
    throw new Error(
      "This application is no longer pending. Refresh the list."
    );
  }

  // Single, Beauty and Multiple
  if (!average) {
    return {
      certificateDesign: design(
        cert.certificateDesign || preference
      )
    };
  }

  // Semester courses
  const history = historyOf(cert);

  const key = semesterKey(cert.semesterNumber);

  if (
    !average.approvedSemesters
      .map(Number)
      .includes(Number(key))
  ) {
    throw new Error(
      "Semester missing from approved results. Refresh and retry."
    );
  }

  history[key] ??= {
    design: design(preference),
    percentage: Math.round(average.percentage),
    grade: average.grade
  };

  return {
    certificateDesign: history[key].design,

    semesterDesigns: JSON.stringify(history)
  };
}

// ============================================
// GET SAVED DESIGN FOR PRINTING
// ============================================

export function resolvePrint(
  cert,
  isSemester,
  requested
) {
  if (!isSemester) {
    if (cert.status !== "approved") {
      throw new Error(
        "Certificate approval is required."
      );
    }

    return {
      record: cert,
      version: design(cert.certificateDesign),
      semesters: []
    };
  }

  const history = historyOf(cert);

  const semesters = Object.keys(history);

  const key = semesterKey(
    requested ||
    (
      history[cert.semesterNumber]
        ? cert.semesterNumber
        : semesters.at(-1)
    )
  );

  const entry = history[key];

  if (!entry) {
    throw new Error(
      "This semester has not been approved."
    );
  }

  return {
    semesters,

    version: entry.design,

    record: {
      ...cert,

      semesterNumber: Number(key),

      overallPercentage:
        entry.percentage ??
        cert.overallPercentage,

      overallGrade:
        entry.grade ??
        cert.overallGrade,

      certificateDesign: entry.design
    }
  };
}
`
);

// ============================================
// 2. AUTOMATIC PRINT DESIGN SELECTOR
// ============================================

add(
  lib + "/ApprovedPrint.jsx",
  `"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { databases } from "@/lib/appwrite";
import { resolvePrint } from "./designs.mjs";

export default function ApprovedPrint({
  type,
  Old,
  New,
  image
}) {
  const { id } = useParams();

  const [state, setState] = useState(null);

  const [selection, select] = useState(null);

  const semester = type.startsWith("semester-");

  useEffect(() => {
    let active = true;

    async function read() {
      try {
        const cert = await databases.getDocument(
          process.env.NEXT_PUBLIC_APPWRITE_DATABASE_ID,
          "certificates",
          id
        );

        const requested =
          selection?.id === id
            ? selection.number
            : new URLSearchParams(
                window.location.search
              ).get("semester");

        const result = resolvePrint(
          cert,
          semester,
          requested
        );

        // Check whether the new background exists
        if (result.version === "new") {
          const background = new Image();

          background.src = image;

          try {
            await background.decode();
          } catch {
            throw new Error(
              "Cannot load the approved template. Please check " +
                image
            );
          }
        }

        if (active) {
          setState({
            ...result,
            id
          });
        }

      } catch (error) {
        if (active) {
          setState({
            id,
            error:
              error.message ||
              "Unable to open this document."
          });
        }
      }
    }

    if (id) read();

    return () => {
      active = false;
    };
  }, [id, selection, semester, image]);

  if (!state || state.id !== id) {
    return (
      <p className="p-8">
        Loading approved design...
      </p>
    );
  }

  if (state.error) {
    return (
      <p
        role="alert"
        className="p-8 text-red-700"
      >
        {state.error}
      </p>
    );
  }

  const Layout =
    state.version === "new" ? New : Old;

  return (
    <>
      {state.semesters.length > 1 && (
        <label className="flex items-center justify-center gap-3 bg-slate-50 p-3 text-slate-800 print:hidden">

          Approved semester

          <select
            className="rounded border bg-white px-3 py-2"
            value={state.record.semesterNumber}

            onChange={(event) => {
              const number = event.target.value;

              const url = new URL(
                window.location.href
              );

              url.searchParams.set(
                "semester",
                number
              );

              window.history.replaceState(
                window.history.state,
                "",
                url
              );

              setState(null);

              select({
                id,
                number
              });
            }}
          >
            {state.semesters.map(n => (
              <option key={n} value={n}>
                Semester {n}
              </option>
            ))}
          </select>
        </label>
      )}

      <Layout
        key={
          id + "-" + state.record.semesterNumber
        }
        approvedRecord={state.record}
      />
    </>
  );
}
`
);

// ============================================
// 3. ADMIN FRANCHISE EDIT PAGE
// ============================================

edit(admin + "/franchise/page.jsx", (source) => {
  let s = once(
    source,

    /const openEdit = \(req\) => \{\s*setEditing\(req.\$id\)\s*setEditData\(req\)\s*\}/,

    `const openEdit = async (req) => {
    try {
      const current = await databases.getDocument(
        DATABASE_ID,
        "franchise_approved",
        req.$id
      );

      setEditData({
        ...current,
        certificateDesign:
          current.certificateDesign || "old"
      });

      setEditing(current.$id);

    } catch (error) {
      alert(
        error.message ||
        "Unable to load franchise."
      );
    }
  }`
  );

  s = once(
    s,

    /let updatedData = \{\s*name: editData.name,/,

    `let updatedData = {
      certificateDesign:
        editData.certificateDesign || "old",

      name: editData.name,`
  );

  return once(
    s,

    /Edit Franchise Details\s*<\/h2>/,

    `Edit Franchise Details
            </h2>

            <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-slate-900">

              <label
                htmlFor="certificateDesign"
                className="block text-sm font-semibold"
              >
                Certificate and Marksheet Design
              </label>

              <select
                id="certificateDesign"
                className="mt-2 w-full rounded-lg border border-indigo-200 bg-white p-3"

                value={
                  editData.certificateDesign || "old"
                }

                onChange={(e) =>
                  setEditData({
                    ...editData,
                    certificateDesign: e.target.value
                  })
                }
              >
                <option value="old">
                  Old Certificate and Marksheet
                </option>

                <option value="new">
                  New Certificate and Marksheet
                </option>
              </select>

              <p className="mt-2 text-sm text-slate-600">
                Applies to future approvals, including
                pending applications, across all four
                course types. Previously approved
                documents keep their design.
              </p>

            </div>`
  );
});

// ============================================
// 4. ADMIN CERTIFICATE APPROVAL
// ============================================

edit(admin + "/certificates/page.jsx", (source) => {
  let s = once(
    source,

    /import \{ Query \} from "appwrite";/,

    `import { Query } from "appwrite";

  import {
    design,
    approvalFields,
    historyOf
  } from "@/lib/bnmi-designs/designs.mjs";`
  );

  s = once(
    s,

    /const approveCertificate = async \(id, cert\) => \{\s*try \{/,

    `const approveCertificate = async (id, listed) => {
      try {
        const cert = await databases.getDocument(
          DATABASE_ID,
          CERT_COLLECTION,
          id
        );

        if (
          cert.status !== "pending" ||
          cert.semesterNumber !== listed.semesterNumber ||
          cert.$updatedAt !== listed.$updatedAt
        ) {
          await loadCertificates();

          throw new Error(
            "Application changed. Review the refreshed list."
          );
        }`
  );

  // Remove previous duplicate franchise queries

  s = once(
    s,

    /\/\/ 3\. Load franchise[\s\S]*?franchiseRes\.documents\[0\] \|\| \{\};/,

    ""
  );

  s = once(
    s,

    /\/\/ ✅ FETCH FRANCHISE\s*const franchiseRes = await databases.listDocuments\([\s\S]*?const franchiseData =\s*franchiseRes.documents\[0\];/,

    ""
  );

  // Fetch current franchise design during approval

  s = once(
    s,

    /if \(studentData.courseType === "semester"\) \{\s*\/\/ 1\. Approve current semester result/,

    `const matches = await databases.listDocuments(
          DATABASE_ID,
          "franchise_approved",
          [
            Query.equal(
              "email",
              studentData.franchiseEmail
            ),
            Query.limit(2)
          ]
        );

        if (matches.documents.length !== 1) {
          throw new Error(
            "Approval stopped. Check the franchise email and duplicate franchise records."
          );
        }

        const franchiseData =
          matches.documents[0];

        const preference = design(
          franchiseData.certificateDesign
        );

        if (
          studentData.courseType === "semester"
        ) {
          const franchise = franchiseData;

          historyOf(cert);

          // 1. Approve current semester result`
  );

  // Semester approval

  s = once(
    s,

    /status: "approved",\s*\/\/ =+\s*\/\/ Certificate Details/,

    `status: "approved",

    ...approvalFields(
      cert,
      preference,
      avg
    ),

    // Certificate Details`
  );

  // Single / Beauty / Multiple approval

  s = once(
    s,

    /status: "approved",\s*certificateNo,\s*issueDate,/,

    `status: "approved",

            ...approvalFields(
              cert,
              preference
            ),

            certificateNo,
            issueDate,`
  );

  // Open the correct semester marksheet

  return once(
    s,

    /semester-marksheet\/\$\{cert\.\$id\}/,

    'semester-marksheet/${cert.$id}?semester=${Number(semester)}'
  );
});

// ============================================
// 5. FRANCHISE CERTIFICATE APPLICATION PAGE
// ============================================

edit(base + "/page.jsx", (source) => {
  let s = once(
    source,

    /if \(existingCert.documents.length > 0\) \{/,

    `if (existingCert.documents.length > 0) {

    const previous = existingCert.documents[0];

    const sem = Number(student.semesterNumber);

    if (previous.status === "pending") {
      throw new Error(
        "An application for " +
        student.studentName +
        " is already pending. Wait for approval before applying again."
      );
    }

    if (
      previous.status === "approved" &&
      student.courseType !== "semester"
    ) {
      throw new Error(
        "Already approved for " +
        student.studentName
      );
    }

    const approved = String(
      previous.approvedSemesters || ""
    )
      .split(",")
      .map(Number);

    if (
      student.courseType === "semester" &&
      (
        approved.includes(sem) ||
        (
          previous.status === "approved" &&
          Number(previous.semesterNumber) === sem
        )
      )
    ) {
      throw new Error(
        "This semester has already been approved."
      );
    }`
  );

  s = once(
    s,

    /approvedSemesters:\s*existingCert.documents\[0\].approvedSemesters \|\| "",/,

    `approvedSemesters:
      previous.approvedSemesters ||
      (
        previous.status === "approved" &&
        previous.semesterNumber
          ? String(previous.semesterNumber)
          : ""
      ),`
  );

  return once(
    s,

    /for \(const id of selected\) \{/,

    `const batch = selected.map(
        id => results.find(
          r => r.$id === id
        )?.studentId
      );

      if (new Set(batch).size !== batch.length) {
        alert(
          "Apply for one semester per student at a time."
        );
        return;
      }

      for (const id of selected) {`
  );
});

// ============================================
// 6. FRANCHISE VIEW CERTIFICATE PAGE
// ============================================

edit(base + "/view/page.jsx", (source) => {
  let s = once(
    source,

    /Query.equal\("status", "approved"\),\s*Query.equal\("createdById", userId\)/,

    `Query.equal(
            "status",
            ["approved", "pending", "rejected"]
          ),

          Query.equal("createdById", userId)`
  );

  s = once(
    s,

    /setCertificates\(res.documents\);/,

    `setCertificates(
        res.documents.filter(
          c =>
            c.status === "approved" ||
            (
              c.courseType === "semester" &&
              c.approvedSemesters
            )
        )
      );`
  );

  s = once(
    s,

    /\{c.marks\}/,

    `{c.status === "approved"
        ? c.marks
        : c.overallPercentage}`
  );

  s = once(
    s,

    /\{c.grade\}/,

    `{c.status === "approved"
        ? c.grade
        : c.overallGrade}`
  );

  return once(
    s,

    /\{c.course\}/,

    `{c.course}

    {c.courseType === "semester" &&
      c.approvedSemesters && (
        <div className="text-xs text-slate-600">
          Approved semesters {c.approvedSemesters}
        </div>
    )}`
  );
});

// ============================================
// 7. ADMIN CERTIFICATE ORDER PAGE
// ============================================

edit(
  admin + "/certificate-order/[id]/page.jsx",

  (source) => {
    const s = once(
      source,

      /<button\s*onClick=\{async \(\) => \{\s*const res = await databases.listDocuments\([\s\S]*?Print All\s*<\/button>/,

      `{["Marksheet", "Certificate", "Print All"].map(
    action => (
      <button
        key={action}
        onClick={() =>
          openOrderDocuments(student, action)
        }
        className="rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
      >
        {action}
      </button>
    )
  )}`
    );

    return once(
      s,

      /export default function OrderDetailsPage\(\) \{/,

      `async function openOrderDocuments(
  student,
  action
) {
  try {
    const res = await databases.listDocuments(
      DATABASE_ID,
      CERTIFICATE_COLLECTION,
      [
        Query.equal(
          "studentId",
          student.studentId
        ),
        Query.limit(1)
      ]
    );

    const cert = res.documents[0];

    if (!cert) {
      throw new Error(
        "Certificate not found."
      );
    }

    const type =
      cert.courseType ||
      student.courseType ||
      "single";

    const prefix = [
      "multiple",
      "beauty",
      "semester"
    ].includes(type)
      ? type + "-"
      : "";

    const url =
      "/login/institute/certificate/";

    const suffix =
      "/" +
      cert.$id +
      (
        type === "semester" &&
        student.semesterNumber
          ? "?semester=" +
            Number(student.semesterNumber)
          : ""
      );

    if (action !== "Marksheet") {
      window.open(
        url +
        (
          prefix
            ? prefix + "certificate"
            : "print"
        ) +
        suffix,
        "_blank"
      );
    }

    if (action !== "Certificate") {
      window.open(
        url +
        prefix +
        "marksheet" +
        suffix,
        "_blank"
      );
    }

  } catch (error) {
    alert(error.message);
  }
}

export default function OrderDetailsPage() {`
    );
  }
);

// ============================================
// 8. CREATE OLD AND NEW LAYOUTS
// FOR ALL CERTIFICATES AND MARKSHEETS
// ============================================

for (const course of [
  "single",
  "beauty",
  "multiple",
  "semester"
]) {
  for (const kind of [
    "certificate",
    "marksheet"
  ]) {
    const type = course + "-" + kind;

    const route =
      course === "single"
        ? kind === "certificate"
          ? "print"
          : kind
        : type;

    const dir =
      base + "/" + route + "/[id]";

    const image =
      "/bnmi-designs/new/" + type + ".png";

    console.log("Preparing " + type);

    edit(dir + "/page.jsx", (source) => {
      let s = once(
        source,

        /export default function (\w+)\(\)\s*\{/,

        source.match(
          /export default function \w+/
        )?.[0] + "({ approvedRecord }) {"
      );
if (type === "semester-marksheet") {

  // ============================================
  // FIND SEMESTER MARKSHEET LOADING FUNCTION
  // ============================================

  const loader =
    /useEffect\s*\(\s*\(\s*\)\s*=>\s*\{(?:(?!\buseEffect\s*\()[\s\S])*?\bloadAllData\s*\([^)]*\)[\s\S]*?\}\s*,\s*\[[^\]]*\]\s*\)\s*;?/g;

  if (
    s.match(loader)?.length !== 1 ||
    !/\bloadAllData\s*=\s*async\s*\(\s*studentId\s*,\s*semesterNumber\s*,?\s*\)/.test(s)
  ) {
    throw Error(
      "Different semester loader in " +
      dir +
      "/page.jsx"
    );
  }

  // ============================================
  // LOAD APPROVED STUDENT AND SEMESTER
  // ============================================

  s = s.replace(
    loader,

    () => `useEffect(() => {

      loadAllData(
        approvedRecord.studentId,
        Number(approvedRecord.semesterNumber)
      );

    }, [approvedRecord]);`
  );

  // ============================================
  // USE CORRECT APPROVED CERTIFICATE
  // ============================================

  s = once(
    s,

    /const\s+certificateRes\s*=\s*await\s+databases\.listDocuments\s*\(\s*DATABASE_ID\s*,\s*(?:CERTIFICATE_COLLECTION|["']certificates["'])\s*,\s*\[[^;]*?\]\s*,?\s*\)\s*;?/,

    `const certificateRes = {
      documents: [approvedRecord],
      total: 1
    };`
  );

} else {
        s = once(
          s,

          /await databases.getDocument\(\s*(?:process.env.NEXT_PUBLIC_APPWRITE_DATABASE_ID|DATABASE_ID),\s*"certificates",\s*id\s*\)/,

          "approvedRecord"
        );
      }

      const template =
        /src="\/(certificate|singlemark|multiplemarksheet)\.png"/;

      // Create independent new layout

      const newer = once(
        s,
        template,
        'src="' + image + '"'
      );

      // Create OLD file

      add(
        dir + "/Old.jsx",
        s
      );

      // Create NEW file

      add(
        dir + "/New.jsx",
        newer
      );

      // Replace main page with automatic selector

      return `"use client";

import ApprovedPrint from "@/lib/bnmi-designs/ApprovedPrint";

import Old from "./Old";

import New from "./New";

export const dynamic = "force-dynamic";

export default function Page() {
  return (
    <ApprovedPrint
      type="${type}"
      Old={Old}
      New={New}
      image="${image}"
    />
  );
}
`;
    });
  }
}

// ============================================
// 9. VALIDATE AND INSTALL
// ============================================

console.log(
  "Validated " + changes.size + " files."
);

if (!process.argv.includes("--apply")) {
  console.log(
    "Preview only. Run again with --apply to install."
  );
} else {
  // Backup original files

  const backup = fs.mkdtempSync(
    path.join(
      os.tmpdir(),
      "bnmi-backup-"
    )
  );

  console.log(
    "Original files backed up at: " + backup
  );

  for (const file of changes.keys()) {
    if (fs.existsSync(file)) {
      const dest = path.join(
        backup,
        file
      );

      fs.mkdirSync(
        path.dirname(dest),
        {
          recursive: true
        }
      );

      fs.copyFileSync(
        file,
        dest
      );
    }
  }

  // Create folder for new backgrounds

  fs.mkdirSync(
    "public/bnmi-designs/new",
    {
      recursive: true
    }
  );

  // Write updated project files

  for (const [file, content] of changes) {
    fs.mkdirSync(
      path.dirname(file),
      {
        recursive: true
      }
    );

    fs.writeFileSync(
      file,
      content
    );
  }

  console.log(
    "======================================"
  );

  console.log(
    "BNMI CERTIFICATE SYSTEM INSTALLED"
  );

  console.log(
    "Add eight PNG files before enabling New."
  );

  console.log(
    "======================================"
  );
}