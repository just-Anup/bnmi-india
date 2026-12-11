import { NextResponse } from "next/server";

import {
  POST as webLogin,
} from "../session/route";

import {
  services,
  get,
  student,
  safeProfile,
  json,
  errorResponse,
} from "@/lib/learning-server";

import {
  STUDENT_COOKIE,
} from "@/lib/student-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ==========================================
// SAFE MOBILE STUDENT PROFILE
// ==========================================

function mobileProfile(profile) {
  const extra = [
    "studentId",
    "course",
    "coursePeriod",
    "status",
    "totalFees",
  ];

  return {
    ...safeProfile(profile),

    ...Object.fromEntries(
      extra
        .filter(
          (key) => profile[key] !== undefined
        )
        .map(
          (key) => [key, profile[key]]
        )
    ),
  };
}

// ==========================================
// MOBILE STUDENT LOGIN
// ==========================================

export async function POST(request) {
  try {
    // Reuse the working website login API.

    const response = await webLogin(request);

    if (!response.ok) {
      return response;
    }

    const body = await response.json();

    const token =
      response.cookies.get(
        STUDENT_COOKIE
      )?.value;

    if (!token || !body.student?.$id) {
      return json(
        {
          error:
            "Student session could not be created.",
        },
        500
      );
    }

    const { db } = services();

    const profile = await get(
      db,
      "student_admissions",
      body.student.$id
    );

    if (!profile) {
      return json(
        {
          error: "Student admission unavailable.",
        },
        403
      );
    }

    return NextResponse.json(
      {
        student: mobileProfile(profile),
        token,
      },
      {
        headers: {
          "Cache-Control": "no-store, private",
        },
      }
    );
  } catch (error) {
    return errorResponse(error);
  }
}

// ==========================================
// RESTORE MOBILE STUDENT SESSION
// ==========================================

export async function GET(request) {
  try {
    const { db } = services();

    const s = await student(
      request,
      db,
      true
    );

    return json({
      student: mobileProfile(s.profile),
    });
  } catch (error) {
    return errorResponse(error);
  }
}