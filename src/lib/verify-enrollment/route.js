import {
  Client,
  Databases,
  Query
} from "node-appwrite";

import {
  admissionId
} from "@/lib/enrollment.mjs";

import {
  verifyEnrollment
} from "@/lib/verify-enrollment.mjs";

export const runtime = "nodejs";

// ========================================
// RESPONSE HELPER
// ========================================

function reply(data, status) {

  return Response.json(
    data,
    {
      status,

      headers: {
        "Cache-Control": "no-store"
      }
    }
  );
}

// ========================================
// VERIFY ENROLLMENT
// ========================================

export async function POST(request) {

  const body = await request
    .json()
    .catch(() => null);

  const id = admissionId(
    body?.enrollmentNumber
  );

  if (!id) {

    return reply(
      {
        error:
          "Enter a valid BNMI enrollment number."
      },
      400
    );
  }

  try {

    // ========================================
    // APPWRITE SERVER CONNECTION
    // ========================================

    const client = new Client()

      .setEndpoint(
        process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT
      )

      .setProject(
        process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID
      )

      .setKey(
        process.env.APPWRITE_API_KEY
      );

    const databases = new Databases(client);

    // ========================================
    // VERIFY STUDENT
    // ========================================

    const data = await verifyEnrollment(
      databases,

      process.env.NEXT_PUBLIC_APPWRITE_DATABASE_ID,

      Query,

      id
    );

    if (!data) {

      return reply(
        {
          error: "Enrollment not found."
        },
        404
      );
    }

    return reply(data, 200);

  } catch {

    return reply(
      {
        error:
          "Verification is unavailable. Please try again later."
      },
      503
    );
  }
}