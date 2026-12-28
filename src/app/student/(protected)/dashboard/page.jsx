"use client";

import {
  useEffect,
  useState,
} from "react";

import {
  useRouter,
} from "next/navigation";

import {
  enrollmentNumber,
} from "@/lib/enrollment.mjs";

import {
  GraduationCap,
  UserRound,
  BookOpen,
  FileText,
  ArrowRight,
  Building2,
  Wallet,
  Gift,
  Users,
  ClipboardList,
} from "lucide-react";

// ==========================================
// CALCULATE STUDENT AGE
// ==========================================

function calculateAge(dob) {
  if (!dob) return "-";

  const birth = new Date(dob);

  if (Number.isNaN(birth.getTime())) {
    return "-";
  }

  const today = new Date();

  let age =
    today.getFullYear() -
    birth.getFullYear();

  const month =
    today.getMonth() -
    birth.getMonth();

  if (
    month < 0 ||
    (
      month === 0 &&
      today.getDate() < birth.getDate()
    )
  ) {
    age--;
  }

  return age >= 0 ? age : "-";
}

// ==========================================
// STUDENT INFORMATION FIELD
// ==========================================

function InfoField({
  label,
  value,
  className = "",
}) {
  return (
    <div className={className}>

      <p className="text-sm text-gray-500 mb-1">
        {label}
      </p>

      <p className="font-medium text-gray-900 break-words">
        {value ?? "-"}
      </p>

    </div>
  );
}

// ==========================================
// STUDENT DASHBOARD
// ==========================================

export default function StudentDashboard() {
  const router = useRouter();

  const [student, setStudent] =
    useState(null);

  const [loading, setLoading] =
    useState(true);

  // ========================================
  // LOAD LOGGED-IN STUDENT
  // ========================================

  useEffect(() => {
    try {
      const data =
        localStorage.getItem("student");

      if (!data) {
        router.replace("/student/login");
        return;
      }

      const parsedStudent =
        JSON.parse(data);

      if (
        !parsedStudent ||
        typeof parsedStudent !== "object" ||
        !parsedStudent.$id
      ) {
        localStorage.removeItem("student");

        router.replace("/student/login");

        return;
      }

      setStudent(parsedStudent);

    } catch {
      router.replace("/student/login");

    } finally {
      setLoading(false);
    }
  }, [router]);

  // ========================================
  // LOADING SCREEN
  // ========================================

  if (loading) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center">

        <div className="h-12 w-12 animate-spin rounded-full border-4 border-orange-200 border-t-orange-500" />

        <p className="mt-4 text-sm text-gray-500">
          Loading student dashboard...
        </p>

      </div>
    );
  }

  if (!student) {
    return null;
  }

  // ========================================
  // ENROLLMENT NUMBER
  // ========================================

  let enrollment = "-";

  try {
    enrollment =
      enrollmentNumber(student.$id) || "-";
  } catch {
    enrollment = "-";
  }

  // ========================================
  // FORMAT SUBJECTS
  // ========================================

  const studentSubjects =
    Array.isArray(student.subjects)

      ? student.subjects.join(", ")

      : String(student.subjects || "")
          .split("||")
          .map((subject) => subject.trim())
          .filter(Boolean)
          .join(", ");

  // ========================================
  // USER INTERFACE
  // ========================================

  return (
    <div className="space-y-6 pb-10">

      {/* ====================================
          WELCOME HEADER
      ==================================== */}

      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-slate-950 via-slate-900 to-blue-950 p-6 text-white shadow-lg md:p-8">

        <div className="absolute -right-14 -top-14 h-52 w-52 rounded-full bg-orange-500/15 blur-3xl" />

        <div className="relative flex flex-col gap-6 md:flex-row md:items-center md:justify-between">

          <div>

            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-orange-400">
              Student Dashboard
            </p>

            <h1 className="text-2xl font-bold md:text-3xl">
              Welcome, {student.studentName || "Student"}
            </h1>

            <p className="mt-2 text-sm text-slate-300">
              Manage your courses, examinations,
              results and documents.
            </p>

            <div className="mt-5 inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/10 px-3 py-2">

              <GraduationCap
                size={18}
                className="text-orange-400"
              />

              <span className="break-all text-sm">
                {enrollment}
              </span>

            </div>

          </div>

          <div className="hidden rounded-2xl bg-white/10 p-6 md:block">

            <GraduationCap
              size={70}
              className="text-orange-400"
            />

          </div>

        </div>

      </div>

      {/* ====================================
          QUICK ACCESS
      ==================================== */}

      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">

        {/* MY COURSES */}

        <button
          type="button"

          onClick={() =>
            router.push("/student/my-courses")
          }

          className="group rounded-2xl border border-gray-200 bg-white p-5 text-left shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-blue-300 hover:shadow-lg"
        >

          <div className="mb-4 flex items-center justify-between">

            <div className="rounded-xl bg-blue-100 p-3 text-blue-600">

              <BookOpen size={25} />

            </div>

            <ArrowRight
              size={20}
              className="text-gray-400 transition-transform group-hover:translate-x-1"
            />

          </div>

          <h2 className="font-semibold text-gray-900">
            My Courses
          </h2>

          <p className="mt-1 text-sm text-gray-500">
            Continue your learning
          </p>

        </button>

        {/* ONLINE EXAMINATION */}

        <button
          type="button"

          onClick={() =>
            router.push("/student/exam")
          }

          className="group rounded-2xl border border-gray-200 bg-white p-5 text-left shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-orange-300 hover:shadow-lg"
        >

          <div className="mb-4 flex items-center justify-between">

            <div className="rounded-xl bg-orange-100 p-3 text-orange-600">

              <ClipboardList size={25} />

            </div>

            <ArrowRight
              size={20}
              className="text-gray-400 transition-transform group-hover:translate-x-1"
            />

          </div>

          <h2 className="font-semibold text-gray-900">
            Examination & Results
          </h2>

          <p className="mt-1 text-sm text-gray-500">
            Attend exams and check results
          </p>

        </button>

        {/* EXPLORE COURSES */}

        <button
          type="button"

          onClick={() =>
            router.push("/student/explore-courses")
          }

          className="group rounded-2xl border border-gray-200 bg-white p-5 text-left shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-purple-300 hover:shadow-lg"
        >

          <div className="mb-4 flex items-center justify-between">

            <div className="rounded-xl bg-purple-100 p-3 text-purple-600">

              <GraduationCap size={25} />

            </div>

            <ArrowRight
              size={20}
              className="text-gray-400 transition-transform group-hover:translate-x-1"
            />

          </div>

          <h2 className="font-semibold text-gray-900">
            Explore Courses
          </h2>

          <p className="mt-1 text-sm text-gray-500">
            Discover more courses
          </p>

        </button>

      </div>

      {/* ====================================
          STUDENT INFORMATION
      ==================================== */}

      <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">

        <div className="mb-6 flex items-center gap-3 border-b border-gray-100 pb-4">

          <div className="rounded-xl bg-orange-100 p-3 text-orange-600">

            <UserRound size={24} />

          </div>

          <div>

            <h2 className="text-lg font-bold text-gray-900">
              Student Information
            </h2>

            <p className="text-sm text-gray-500">
              Your admission and personal details
            </p>

          </div>

        </div>

        <div className="grid grid-cols-1 gap-6 text-sm sm:grid-cols-2 lg:grid-cols-3">

          <InfoField
            label="Student Name"
            value={student.studentName || "-"}
          />

          <InfoField
            label="Father Name"
            value={student.fatherName || "-"}
          />

          <InfoField
            label="Mother Name"
            value={student.motherName || "-"}
          />

          {/* ENROLLMENT NUMBER */}

          <div>

            <p className="mb-1 text-sm text-gray-500">
              Enrollment Number
            </p>

            <p className="break-all font-semibold text-blue-600">
              {enrollment}
            </p>

          </div>

          <InfoField
            label="Roll Number"
            value={student.rollNumber || "-"}
          />

          <InfoField
            label="Age"
            value={calculateAge(student.dob)}
          />

          <InfoField
            label="Mobile Number"
            value={student.mobile || "-"}
          />

          <InfoField
            label="Institute Name"
            value={student.instituteName || "-"}
            className="lg:col-span-2"
          />

          <InfoField
            label="Address"
            value={student.address || "-"}
            className="sm:col-span-2 lg:col-span-3"
          />

        </div>

      </div>

      {/* ====================================
          COURSE AND EXAMINATION
      ==================================== */}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">

        {/* COURSE INFORMATION */}

        <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">

          <div className="mb-5 flex items-center gap-3">

            <div className="rounded-xl bg-blue-100 p-3 text-blue-600">

              <BookOpen size={24} />

            </div>

            <h2 className="text-lg font-bold text-gray-900">
              Course Information
            </h2>

          </div>

          <div className="space-y-5">

            <InfoField
              label="Course Name"
              value={student.courseName || "-"}
            />

            <InfoField
              label="Course Code"
              value={student.courseCode || "-"}
            />

            <InfoField
              label="Course Type"
              value={
                student.courseType
                  ? student.courseType.toUpperCase()
                  : "-"
              }
            />

            <InfoField
              label="Subjects"
              value={studentSubjects || "-"}
            />

            <div className="flex items-start gap-3 rounded-xl bg-slate-50 p-4">

              <Building2
                size={20}
                className="mt-1 shrink-0 text-gray-500"
              />

              <div>

                <p className="text-xs text-gray-500">
                  Registered Institute
                </p>

                <p className="mt-1 text-sm font-medium text-gray-900">
                  {student.instituteName || "-"}
                </p>

              </div>

            </div>

          </div>

        </div>

        {/* EXAMINATION AND DOCUMENTS */}

        <div className="rounded-2xl border border-orange-200 bg-gradient-to-br from-orange-50 to-white p-6 shadow-sm">

          <div className="mb-5 flex items-center gap-3">

            <div className="rounded-xl bg-orange-500 p-3 text-white">

              <FileText size={24} />

            </div>

            <h2 className="text-lg font-bold text-gray-900">
              Examination & Documents
            </h2>

          </div>

          <p className="mb-6 text-sm leading-6 text-gray-600">
            Access your examination, view your
            results and download your approved
            certificate and marksheet.
          </p>

          <div className="space-y-3">

            <div className="flex items-center gap-3 rounded-xl border border-orange-100 bg-white p-4">

              <ClipboardList
                size={20}
                className="text-orange-500"
              />

              <span className="text-sm font-medium text-gray-700">
                Online Examination
              </span>

            </div>

            <div className="flex items-center gap-3 rounded-xl border border-orange-100 bg-white p-4">

              <FileText
                size={20}
                className="text-green-600"
              />

              <span className="text-sm font-medium text-gray-700">
                Examination Results
              </span>

            </div>

            <div className="flex items-center gap-3 rounded-xl border border-orange-100 bg-white p-4">

              <GraduationCap
                size={20}
                className="text-blue-600"
              />

              <span className="text-sm font-medium text-gray-700">
                Certificate & Marksheet
              </span>

            </div>

          </div>

          <button
            type="button"

            onClick={() =>
              router.push("/student/exam")
            }

            className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-orange-600 px-5 py-3 font-semibold text-white shadow-md transition-all duration-300 hover:-translate-y-1 hover:shadow-lg"
          >

            Open Examination Portal

            <ArrowRight size={20} />

          </button>

          <p className="mt-4 text-center text-xs leading-5 text-gray-500">
            Certificates and marksheets are
            available after final approval from
            BNMI administration.
          </p>

        </div>

      </div>

      {/* ====================================
          FEE INFORMATION
      ==================================== */}

      <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">

        <div className="mb-4 flex items-center gap-3">

          <div className="rounded-xl bg-green-100 p-3 text-green-600">

            <Wallet size={24} />

          </div>

          <h2 className="text-lg font-bold text-gray-900">
            Fee Summary
          </h2>

        </div>

        <div className="rounded-xl bg-gray-50 p-5">

          <p className="text-sm leading-6 text-gray-600">
            Please contact your registered institute
            for payment history, installment details
            and outstanding fees.
          </p>

        </div>

      </div>

      {/* ====================================
          WALLET AND REFERRALS
      ==================================== */}

      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">

        {/* REFER AND EARN */}

        <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">

          <Gift
            size={25}
            className="mb-3 text-purple-600"
          />

          <h2 className="font-semibold text-gray-800">
            Refer & Earn
          </h2>

          <p className="mt-2 text-sm text-gray-500">
            Coming soon
          </p>

        </div>

        {/* WALLET */}

        <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">

          <Wallet
            size={25}
            className="mb-3 text-green-600"
          />

          <h2 className="font-semibold text-gray-800">
            Wallet Balance
          </h2>

          <p className="mt-2 text-sm text-gray-500">
            Coming soon
          </p>

        </div>

        {/* REFERRAL EARNINGS */}

        <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">

          <Users
            size={25}
            className="mb-3 text-blue-600"
          />

          <h2 className="font-semibold text-gray-800">
            Referral Earnings
          </h2>

          <p className="mt-2 text-sm text-gray-500">
            Coming soon
          </p>

        </div>

      </div>

    </div>
  );
}