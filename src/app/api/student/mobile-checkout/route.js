import { NextRequest } from "next/server";

import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
} from "node:crypto";

import {
  services,
  student,
  course,
  json,
  fail,
  errorResponse,
} from "@/lib/learning-server";

import {
  readStudentSession,
} from "@/lib/student-session";

import {
  POST as learningPost,
} from "@/app/api/learning/v2/route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CHECKOUT_DURATION = 20 * 60;

// ==========================================
// CHECKOUT ENCRYPTION KEY
// ==========================================

function checkoutKey() {
  const secret = process.env.STUDENT_SESSION_SECRET;

  if (
    !secret ||
    !/^[a-f0-9]{64}$/i.test(secret)
  ) {
    fail(
      "Student session secret is not configured correctly.",
      503
    );
  }

  return createHmac(
    "sha256",
    Buffer.from(secret, "hex")
  )
    .update("bnmi-mobile-checkout-v1")
    .digest();
}

// ==========================================
// CREATE SECURE CHECKOUT TICKET
// ==========================================

function createTicket(payload) {
  const iv = randomBytes(12);

  const cipher = createCipheriv(
    "aes-256-gcm",
    checkoutKey(),
    iv
  );

  const encrypted = Buffer.concat([
    cipher.update(
      JSON.stringify(payload),
      "utf8"
    ),
    cipher.final(),
  ]);

  const tag = cipher.getAuthTag();

  return Buffer.concat([
    iv,
    tag,
    encrypted,
  ]).toString("base64url");
}

// ==========================================
// READ SECURE CHECKOUT TICKET
// ==========================================

function readTicket(ticket) {
  try {
    if (
      typeof ticket !== "string" ||
      ticket.length > 8192 ||
      !/^[A-Za-z0-9_-]+$/.test(ticket)
    ) {
      return null;
    }

    const buffer = Buffer.from(
      ticket,
      "base64url"
    );

    if (buffer.length <= 28) {
      return null;
    }

    const iv = buffer.subarray(0, 12);

    const tag = buffer.subarray(12, 28);

    const encrypted = buffer.subarray(28);

    const decipher = createDecipheriv(
      "aes-256-gcm",
      checkoutKey(),
      iv
    );

    decipher.setAuthTag(tag);

    const decrypted = Buffer.concat([
      decipher.update(encrypted),
      decipher.final(),
    ]);

    const payload = JSON.parse(
      decrypted.toString("utf8")
    );

    const now = Math.floor(Date.now() / 1000);

    if (
      !payload ||
      !Number.isFinite(payload.expiresAt) ||
      payload.expiresAt <= now ||
      typeof payload.bearer !== "string" ||
      typeof payload.courseId !== "string" ||
      !payload.courseId ||
      payload.courseId.length > 36
    ) {
      return null;
    }

    return payload;

  } catch {
    return null;
  }
}

// ==========================================
// GET: CHECK API DEPLOYMENT STATUS
// ==========================================

export async function GET() {
  return json({
    success: true,
    service: "BNMI Mobile Checkout",
    version: "2.0",
    message: "Mobile checkout API is running.",
    methods: ["GET", "POST"],
  });
}

// ==========================================
// POST: MOBILE CHECKOUT OPERATIONS
// ==========================================

export async function POST(request) {
  try {
    let body;

    try {
      body = await request.json();
    } catch {
      return json(
        {
          error: "Invalid checkout request.",
        },
        400
      );
    }

    if (!body || typeof body !== "object") {
      return json(
        {
          error: "Invalid request body.",
        },
        400
      );
    }

    const action = body.action;

    // ======================================
    // CREATE CHECKOUT SESSION
    // ======================================

    if (action === "create") {
      console.log(
        "[Mobile Checkout] Creating session"
      );

      const authorization =
        request.headers.get("authorization");

      const match =
        /^Bearer ([A-Za-z0-9_.-]+)$/i.exec(
          authorization || ""
        );

      if (!match) {
        fail(
          "Please sign in to your student account again.",
          401
        );
      }

      const session =
        readStudentSession(request);

      if (!session) {
        fail(
          "Your student session has expired. Please sign in again.",
          401
        );
      }

      const courseId = body.courseId;

      if (
        typeof courseId !== "string" ||
        !courseId.trim() ||
        courseId.length > 36
      ) {
        fail("Invalid course ID.", 400);
      }

      const { db } = services();

      // Verify the student session against
      // the existing admission record.

      await student(
        request,
        db,
        true
      );

      // Validate the published course.

      const selectedCourse = await course(
        db,
        courseId
      );

      if (!selectedCourse?.$id) {
        fail("Course not found.", 404);
      }

      const now = Math.floor(
        Date.now() / 1000
      );

      const expiresAt = Math.min(
        now + CHECKOUT_DURATION,
        session.expiresAt
      );

      if (
        !Number.isFinite(expiresAt) ||
        expiresAt <= now
      ) {
        fail(
          "Your session has expired. Sign in again.",
          401
        );
      }

      const ticket = createTicket({
        bearer: match[1],

        courseId: selectedCourse.$id,

        title: selectedCourse.title,

        expiresAt,
      });

      console.log(
        "[Mobile Checkout] Session created successfully"
      );

      return json({
        success: true,
        ticket,
        expiresAt,
      });
    }

    // ======================================
    // PAYMENT OPERATIONS
    // ======================================

    const allowedActions = [
      "order",
      "verify",
      "recover",
    ];

    if (!allowedActions.includes(action)) {
      fail(
        "Invalid checkout action.",
        400
      );
    }

    const checkoutTicket = readTicket(
      body.ticket
    );

    if (!checkoutTicket) {
      fail(
        "Checkout session expired. Return to the BNMI app and open checkout again.",
        401
      );
    }

    // ======================================
    // VALIDATE PAYMENT VERIFICATION INPUT
    // ======================================

    if (action === "verify") {
      if (
        typeof body.orderId !== "string" ||
        typeof body.paymentId !== "string" ||
        typeof body.signature !== "string"
      ) {
        fail(
          "Missing payment verification details.",
          400
        );
      }
    }

    // ======================================
    // REUSE EXISTING LEARNING PAYMENT API
    // ======================================

    const internalRequest = new NextRequest(
      new URL(
        "/api/learning/v2",
        request.url
      ),
      {
        method: "POST",

        headers: {
          "Content-Type":
            "application/json",

          Authorization:
            `Bearer ${checkoutTicket.bearer}`,
        },

        body: JSON.stringify({
          action,

          // Never trust a browser-supplied
          // course ID during payment.

          courseId:
            checkoutTicket.courseId,

          orderId: body.orderId,

          paymentId: body.paymentId,

          signature: body.signature,
        }),
      }
    );

    const response = await learningPost(
      internalRequest
    );

    if (!response.ok) {
      return response;
    }

    const result = await response.json();

    return json({
      ...result,

      title: checkoutTicket.title,
    });

  } catch (error) {
    console.warn(
      "[Mobile Checkout] Request failed",
      {
        status: error?.status,
        code: error?.code,
        type: error?.type,
      }
    );

    return errorResponse(error);
  }
}