import { NextResponse } from "next/server";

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

export const dynamic = "force-dynamic";

// ========================================
// API RESPONSE
// ========================================

function reply(data, status = 200) {

  return NextResponse.json(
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
// CHECK API STATUS
// ========================================

export async function GET() {

  return reply({

    success: true,

    message:
      "BNMI Enrollment Verification API is working"

  });
}

// ========================================
// VERIFY ENROLLMENT
// ========================================

export async function POST(request) {

  try {

    const ENDPOINT =
      process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT;

    const PROJECT_ID =
      process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID;

    const DATABASE_ID =
      process.env.NEXT_PUBLIC_APPWRITE_DATABASE_ID;

    const API_KEY =
      process.env.APPWRITE_API_KEY;

    // ========================================
    // CHECK ENVIRONMENT VARIABLES
    // ========================================

    if (
      !ENDPOINT ||
      !PROJECT_ID ||
      !DATABASE_ID ||
      !API_KEY
    ) {

      console.error(
        "Missing Appwrite configuration",
        {
          endpoint: Boolean(ENDPOINT),
          project: Boolean(PROJECT_ID),
          database: Boolean(DATABASE_ID),
          apiKey: Boolean(API_KEY)
        }
      );

      return reply(
        {
          error:
            "Server configuration is incomplete."
        },
        500
      );
    }

    // ========================================
    // GET ENROLLMENT NUMBER
    // ========================================

    const body = await request
      .json()
      .catch(() => null);

    const enrollment =
      body?.enrollmentNumber;

    if (!enrollment) {

      return reply(
        {
          error:
            "Please enter enrollment number."
        },
        400
      );
    }

    // ========================================
    // CONVERT TO ADMISSION ID
    // ========================================

    const studentId = admissionId(
      enrollment
    );

    if (!studentId) {

      return reply(
        {
          error:
            "Invalid enrollment number format."
        },
        400
      );
    }

    // ========================================
    // CONNECT APPWRITE
    // ========================================

    const client = new Client();

    client
      .setEndpoint(ENDPOINT)
      .setProject(PROJECT_ID)
      .setKey(API_KEY);

    const databases = new Databases(
      client
    );

    // ========================================
    // FETCH STUDENT
    // ========================================

    const student = await verifyEnrollment(

      databases,

      DATABASE_ID,

      Query,

      studentId

    );

    if (!student) {

      return reply(
        {
          error:
            "No student found with this enrollment number."
        },
        404
      );
    }

    // ========================================
    // SUCCESS
    // ========================================

    return reply(student);

  } catch (error) {

    console.error(
      "ENROLLMENT VERIFICATION ERROR:",
      {
        message: error?.message,
        code: error?.code,
        type: error?.type
      }
    );

    return reply(
      {
        error:
          "Unable to retrieve enrollment details. Please contact BNMI."
      },
      503
    );
  }
}