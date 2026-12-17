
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
