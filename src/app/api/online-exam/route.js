import {
  admin,
  auth,
  student,
  services,
  DB,
  Query,
  json,
  list,
  LearningError,
} from "@/lib/learning-server";

import {
  correction,
  decide,
  exam,
  publish,
  ExamError,
  PRIVATE,
} from "@/lib/exam-service.mjs";
import {
  types,
} from "@/lib/exam-rules.mjs";

export const runtime = "nodejs";

export const maxDuration = 60;

// ==========================================
// DETAILED EXAM ERROR HANDLING
// ==========================================

function failure(error, operation = "request") {

  // ========================================
  // CUSTOM VALIDATION ERRORS
  // ========================================

  if (
    error instanceof LearningError ||
    error instanceof ExamError
  ) {

    if (process.env.NODE_ENV === "development") {
      console.warn(
        "[BNMI ONLINE EXAM]",
        operation,
        error.message
      );
    }

    return json(
      {
        error: error.message,
      },

      error.status || 400
    );
  }

  // ========================================
  // DEVELOPMENT ERROR DETAILS
  // ========================================

  if (process.env.NODE_ENV === "development") {

    console.log(
      "\n=========================================="
    );

    console.log(
      "BNMI ONLINE EXAM ERROR"
    );

    console.log(
      "Operation:",
      operation
    );

    console.log(
      "Error Code:",
      error?.code
    );

    console.log(
      "Error Type:",
      error?.type
    );

    console.log(
      "Error Message:",
      error?.message
    );

    console.log(
      "==========================================\n"
    );

  } else {

    console.error(
      "Exam request failed",
      operation,
      error?.code,
      error?.type
    );
  }

  // ========================================
  // INVALID DATABASE STRUCTURE
  // ========================================

  if (
    error?.type ===
    "document_invalid_structure"
  ) {

    return json(
      {
        error:
          "Unable to save examination data. Please contact your institute.",
      },

      500
    );
  }

  // ========================================
  // TRANSACTION CONFLICT
  // ========================================

  if (error?.code === 409) {

    return json(
      {
        error:
          "Examination data has changed. Please refresh and verify the latest information.",
      },

      409
    );
  }

  // ========================================
  // OTHER ERRORS
  // ========================================

  return json(
    {
      error:
        "Exam service unavailable. Please retry or contact your institute.",
    },

    503
  );
}

// ==========================================
// MAIN POST REQUEST
// ==========================================

export async function POST(request) {

  let operation = "request";

  try {

    // ======================================
    // VALIDATE REQUEST
    // ======================================

    const contentType =
      request.headers.get(
        "content-type"
      );

    const origin =
      request.headers.get(
        "origin"
      );

    const host =
      request.headers.get(
        "host"
      );

    if (
      !contentType?.startsWith(
        "application/json"
      ) ||

      (
        origin &&
        new URL(origin).host !== host
      )
    ) {

      return json(
        {
          error: "Invalid request",
        },

        403
      );
    }

    // ======================================
    // READ REQUEST BODY
    // ======================================

    let body;

    try {

      body = await request.json();

    } catch {

      return json(
        {
          error: "Invalid request data.",
        },

        400
      );
    }

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {

      return json(
        {
          error: "Invalid request body.",
        },

        400
      );
    }

    // ======================================
    // ALLOWED EXAM OPERATIONS
    // ======================================

const allowedOperations = [

  // ADMIN

  "catalog",
  "inspect",
  "publish",
  "retire",
  "decide",

  // CERTIFICATE CORRECTION

  "correctionList",
  "correctionDecision",
  "requestCorrection",

  // FRANCHISE

  "assign",
  "reset",
  "mode",
  "apply",
  "adjust",

  // STUDENT

  "document",
  "status",
  "begin",
  "save",
  "submit",
];
    if (
      !allowedOperations.includes(
        body.action
      )
    ) {

      return json(
        {
          error:
            "Unknown examination operation.",
        },

        400
      );
    }

    operation = body.action;

    const { db } = services();

    // ======================================
    // ADMIN CERTIFICATE APPROVAL
    // ======================================

    if (body.action === "decide") {

      const user =
        await admin(request);

      const result =
        await decide(
          db,

          DB,

          body,

          user.$id
        );

      return json(result);
    }

    // ==========================================
// ADMIN MARKS CORRECTION MANAGEMENT
// ==========================================

if (
  [
    "correctionList",
    "correctionDecision",
  ].includes(body.action)
) {

  const user = await admin(request);

  const result = await correction(
    db,

    DB,

    body,

    user,

    true
  );

  return json(result);
}
    // ======================================
    // ADMIN QUESTION PAPER MANAGEMENT
    // ======================================

    if (
      [
        "catalog",
        "inspect",
        "publish",
        "retire",
      ].includes(body.action)
    ) {

      // Verify BNMI admin.

      await admin(request);

      // ====================================
      // LOAD AVAILABLE COURSES
      // ====================================

      if (body.action === "catalog") {

        const admissions =
          await list(
            db,

            "student_admissions",

            [
              Query.select([
                "courseType",
                "courseName",
                "subjects",
                "$id",
              ]),
            ]
          );

        const options =
          new Map();

        for (
          const admission
          of admissions
        ) {

          if (
            types.includes(
              admission.courseType
            ) &&

            admission.courseName
          ) {

            const row = {

              courseType:
                admission.courseType,

              courseName:
                admission.courseName,
            };

            options.set(
              JSON.stringify(row),

              row
            );
          }
        }

        return json({
          options: [
            ...options.values(),
          ],
        });
      }

      // ====================================
      // PUBLISH / INSPECT / RETIRE PAPER
      // ====================================

      return json(
        await publish(
          db,

          DB,

          body
        )
      );
    }

    // ======================================
    // FRANCHISE EXAM MANAGEMENT
    // ======================================

  if (
  [
    "assign",
    "reset",
    "mode",
    "apply",
    "adjust",
    "requestCorrection",
  ].includes(body.action)
){

      // ====================================
      // VERIFY FRANCHISE LOGIN
      // ====================================

      const owner =
        await auth(request);

      // ====================================
      // VERIFY APPROVED FRANCHISE
      // ====================================

      const profiles =
        await db.listDocuments(
          DB,

          "franchise_approved",

          [
            Query.equal(
              "email",

              owner.email
            ),

            Query.limit(1),
          ]
        );

      if (
        !profiles.documents.length
      ) {

        return json(
          {
            error:
              "Institute approval required.",
          },

          403
        );
      }

      // ====================================
      // VALIDATE STUDENT ID
      // ====================================

      if (
        typeof body.id !== "string" ||
        !body.id.trim()
      ) {

        return json(
          {
            error:
              "A valid student ID is required.",
          },

          400
        );
      }

      // ====================================
      // MANUAL MARKS CORRECTION
      // ====================================

      if (body.action === "adjust") {

        // Validate updated marks.

        if (
          !Number.isInteger(body.total) ||
          body.total < 0 ||
          body.total > 100
        ) {

          return json(
            {
              error:
                "Enter whole-number marks between 0 and 100.",
            },

            400
          );
        }

        // Validate correction reason.

        if (
          typeof body.reason !== "string" ||
          body.reason.trim().length < 5 ||
          body.reason.trim().length > 500
        ) {

          return json(
            {
              error:
                "Please provide a correction reason between 5 and 500 characters.",
            },

            400
          );
        }

        // Verify existing result version.

        if (
          typeof body.updated !== "string" ||
          !body.updated.trim()
        ) {

          return json(
            {
              error:
                "Result information is outdated. Please refresh the page.",
            },

            400
          );
        }
      }
// ==========================================
// REQUEST APPROVED MARKS CORRECTION
// ==========================================

if (
  body.action === "requestCorrection"
) {

  const correctionResult =
    await correction(
      db,

      DB,

      body,

      owner,

      false
    );

  return json(correctionResult);
}

      // ====================================
      // EXECUTE FRANCHISE OPERATION
      // ====================================

      const result =
        await exam(
          db,

          DB,

          body.id,

          body,

          owner
        );

      return json(result);
    }

    // ======================================
    // STUDENT EXAM MANAGEMENT
    // ======================================

    if (
      ![
        "document",
        "status",
        "begin",
        "save",
        "submit",
      ].includes(body.action)
    ) {

      return json(
        {
          error:
            "Unknown examination operation.",
        },

        400
      );
    }

    // ======================================
    // VERIFY STUDENT SESSION
    // ======================================

    const { profile } =
      await student(
        request,

        db
      );

    // ======================================
    // EXECUTE STUDENT OPERATION
    // ======================================

    const result =
      await exam(
        db,

        DB,

        profile.$id,

        body
      );

    return json(result);

  } catch (error) {

    return failure(
      error,
      operation
    );
  }
}

// ==========================================
// AUTOMATIC EXAMINATION EXPIRY
// ==========================================

export async function GET(request) {

  // ========================================
  // VERIFY CRON AUTHORIZATION
  // ========================================

  if (
    !process.env.CRON_SECRET ||

    request.headers.get(
      "authorization"
    ) !==
      "Bearer " +
        process.env.CRON_SECRET
  ) {

    return json(
      {
        error: "Unauthorized",
      },

      401
    );
  }

  try {

    const { db } = services();

    // ======================================
    // FIND EXPIRED EXAMINATIONS
    // ======================================

    const expired =
      await db.listDocuments(
        DB,

        PRIVATE,

        [
          Query.greaterThan(
            "due",

            0
          ),

          Query.lessThanEqual(
            "due",

            Math.floor(
              Date.now() / 1000
            )
          ),

          Query.orderAsc(
            "due"
          ),

          Query.limit(20),
        ]
      );

    // ======================================
    // AUTOMATICALLY SUBMIT EXAMINATIONS
    // ======================================

    const results =
      await Promise.allSettled(

        expired.documents.map(
          async (document) => {

            const examination =
              JSON.parse(
                document.payload
              );

            return exam(
              db,

              DB,

              examination.id,

              {
                action: "expire",
              }
            );
          }
        )
      );

    // ======================================
    // COUNT FAILED OPERATIONS
    // ======================================

    const failed =
      results.filter(
        (result) =>
          result.status ===
          "rejected"
      ).length;

    // ======================================
    // RETURN CRON RESULT
    // ======================================

    return json(
      {
        processed:
          results.length - failed,

        failed,
      },

      failed ? 503 : 200
    );

  } catch (error) {

    return failure(
      error,
      "expire"
    );
  }
}