import { NextResponse } from "next/server";

import {
  services,
  DB,
  Query,
  safeProfile,
  list,
} from "@/lib/learning-server";

import {
  STUDENT_COOKIE,
  createStudentSession,
  studentCookieOptions,
  safeEqual,
} from "@/lib/student-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STUDENT_COLLECTION = "student_admissions";

// ==========================================
// STUDENT LOGIN
// ==========================================

export async function POST(request) {
  try {
    const body = await request.json();

    const username = String(
      body?.username ?? ""
    ).trim();

    const password = String(
      body?.password ?? ""
    ).trim();

    // ======================================
    // VALIDATE INPUT
    // ======================================

    if (
      !username ||
      !password ||
      username.length > 255 ||
      password.length > 255
    ) {
      return NextResponse.json(
        {
          error: "Enter your username and password.",
        },
        {
          status: 400,
        }
      );
    }

    // ======================================
    // CONNECT TO APPWRITE
    // ======================================

    const { db } = services();

    // ======================================
    // FETCH MATCHING STUDENTS
    // ======================================

    const students = await list(
      db,
      STUDENT_COLLECTION,
      [
        Query.equal("username", username),
      ]
    );

    // Debug information for local testing

    if (process.env.NODE_ENV === "development") {
      console.log(
        "Matching username records:",
        students.length
      );
    }

    // ======================================
    // CHECK USERNAME AND PASSWORD
    // ======================================

    const matchingStudents = students.filter(
      (item) => {
        const dbUsername = String(
          item.username ?? ""
        )
          .trim()
          .toLowerCase();

        const dbPassword = String(
          item.password ?? ""
        ).trim();

        return (
          dbUsername === username.toLowerCase() &&
          dbPassword !== "" &&
          safeEqual(dbPassword, password)
        );
      }
    );

    // ======================================
    // INVALID CREDENTIALS
    // ======================================

    if (matchingStudents.length === 0) {
      if (process.env.NODE_ENV === "development") {
        console.log(
          "Student login: No matching credentials"
        );
      }

      return NextResponse.json(
        {
          error: "Invalid username or password.",
        },
        {
          status: 401,
        }
      );
    }

    // ======================================
    // DUPLICATE CREDENTIALS
    // ======================================

    if (matchingStudents.length > 1) {
      console.error(
        "Multiple students have identical credentials."
      );

      return NextResponse.json(
        {
          error:
            "Duplicate student credentials found. Please contact your institute.",
        },
        {
          status: 409,
        }
      );
    }

    const student = matchingStudents[0];

    // ======================================
    // CREATE SECURE STUDENT SESSION
    // ======================================

    const token = createStudentSession(student);

    // ======================================
    // CREATE STUDENT RESPONSE
    // ======================================

    const response = NextResponse.json(
      {
        success: true,

        student: safeProfile(student),
      },
      {
        status: 200,

        headers: {
          "Cache-Control": "no-store, private",
        },
      }
    );

    // ======================================
    // SAVE SESSION COOKIE
    // ======================================

    response.cookies.set(
      STUDENT_COOKIE,
      token,
      studentCookieOptions()
    );

    console.log("Student login successful.");

    return response;

  } catch (error) {
    console.error(
      "===================================="
    );

    console.error("STUDENT LOGIN ERROR");

    console.error("Error Code:", error?.code);
    console.error("Error Type:", error?.type);

    console.error(
      "===================================="
    );

    return NextResponse.json(
      {
        error:
          "Unable to sign in. Please try again.",
      },
      {
        status: 500,
      }
    );
  }
}

// ==========================================
// STUDENT LOGOUT
// ==========================================

export async function DELETE() {
  const response = NextResponse.json({
    success: true,
  });

  response.cookies.set(
    STUDENT_COOKIE,
    "",
    {
      ...studentCookieOptions(),
      maxAge: 0,
    }
  );

  return response;
}