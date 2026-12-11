import "server-only";

import {
  createHmac,
  createHash,
  timingSafeEqual,
} from "node:crypto";

export const STUDENT_COOKIE = "bnmi_student_session";

const SESSION_DURATION = 8 * 60 * 60;

// ==========================================
// SESSION SECRET
// ==========================================

function getSecret() {
  const secret = process.env.STUDENT_SESSION_SECRET;

  if (!secret || !/^[a-f0-9]{64}$/i.test(secret)) {
    throw new Error(
      "STUDENT_SESSION_SECRET is not configured correctly."
    );
  }

  return secret;
}

// ==========================================
// SAFE COMPARISON
// ==========================================

export function safeEqual(a, b) {
  const first = createHash("sha256")
    .update(String(a))
    .digest();

  const second = createHash("sha256")
    .update(String(b))
    .digest();

  return timingSafeEqual(first, second);
}

// ==========================================
// CREATE SIGNATURE
// ==========================================

function sign(value) {
  return createHmac("sha256", getSecret())
    .update(value)
    .digest("base64url");
}

// ==========================================
// CREDENTIAL FINGERPRINT
// ==========================================

export function credentialTag(student) {
  return sign(
    JSON.stringify([
      "student-credentials",
      student.$id,
      student.username,
      student.password,
    ])
  );
}

// ==========================================
// CREATE STUDENT SESSION
// ==========================================

export function createStudentSession(student) {
  const payload = {
    studentId: student.$id,

    credentialTag: credentialTag(student),

    expiresAt:
      Math.floor(Date.now() / 1000) +
      SESSION_DURATION,
  };

  const encoded = Buffer.from(
    JSON.stringify(payload)
  ).toString("base64url");

  return `${encoded}.${sign(
    `student-session:${encoded}`
  )}`;
}

// ==========================================
// VERIFY WEBSITE AND MOBILE SESSIONS
// ==========================================

export function readStudentSession(request) {
  const authorization =
    request.headers.get("authorization");

  // Mobile uses a Bearer token.
  // Website uses the existing HttpOnly cookie.

  const token =
    authorization !== null
      ? /^Bearer ([A-Za-z0-9_.-]+)$/i.exec(
          authorization
        )?.[1]
      : request.cookies?.get(STUDENT_COOKIE)?.value;

  if (!token || token.length > 4096) {
    return null;
  }

  try {
    const parts = token.split(".");

    if (parts.length !== 2) {
      return null;
    }

    const [encoded, signature] = parts;

    const expectedSignature = sign(
      `student-session:${encoded}`
    );

    if (!safeEqual(signature, expectedSignature)) {
      return null;
    }

    const payload = JSON.parse(
      Buffer.from(
        encoded,
        "base64url"
      ).toString("utf8")
    );

    if (
      typeof payload.studentId !== "string" ||
      !payload.studentId ||
      payload.studentId.length > 36 ||
      typeof payload.credentialTag !== "string" ||
      !Number.isFinite(payload.expiresAt) ||
      payload.expiresAt <=
        Math.floor(Date.now() / 1000)
    ) {
      return null;
    }

    return payload;
  } catch {
    return null;
  }
}

// ==========================================
// WEBSITE COOKIE SETTINGS
// ==========================================

export function studentCookieOptions() {
  return {
    httpOnly: true,

    secure:
      process.env.NODE_ENV === "production",

    sameSite: "strict",

    path: "/",

    maxAge: SESSION_DURATION,
  };
}