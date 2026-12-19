// Permanent enrollment number generator

const current =
  /^BNMI-\d{4}-[A-Z0-9]{1,10}-[A-HJ-NP-Z2-9]{10}$/;

const validId =
  /^[A-Za-z0-9][A-Za-z0-9._-]{0,35}$/;

const alphabet =
  "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

// ========================================
// CREATE NEW ADMISSION ID
// ========================================

export function createAdmissionId(date, franchise) {

  const year = String(date).slice(0, 4);

  if (!/^\d{4}$/.test(year)) {
    throw new Error("Check the admission date.");
  }

  const clean = (value) =>
    String(value || "")
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "");

  const code =
    clean(franchise.atcCode).slice(-10) ||
    clean(franchise.$id).slice(-6);

  if (!code) {
    throw new Error("Missing institute code.");
  }

  const bytes = crypto.getRandomValues(
    new Uint8Array(10)
  );

  const suffix = Array.from(
    bytes,
    (b) => alphabet[b % 32]
  ).join("");

  return `BNMI-${year}-${code}-${suffix}`;
}

// ========================================
// DISPLAY ENROLLMENT NUMBER
// ========================================

export function enrollmentNumber(id) {

  if (!id || !validId.test(id)) {
    return "";
  }

  // New students

  if (current.test(id)) {
    return id.replaceAll("-", "/");
  }

  // Existing students

  return "BNMI/OLD/" + id;
}

// ========================================
// CONVERT ENROLLMENT NUMBER TO STUDENT ID
// ========================================

export function admissionId(input) {

  if (
    typeof input !== "string" ||
    input.length > 80
  ) {
    return null;
  }

  const value = input.replace(/\s/g, "");

  // Existing students

  if (/^BNMI\/OLD\//i.test(value)) {

    const id = value.slice(9);

    return validId.test(id) &&
      !current.test(id)
      ? id
      : null;
  }

  // New students

  const id = value
    .toUpperCase()
    .replaceAll("/", "-");

  return current.test(id)
    ? id
    : null;
}