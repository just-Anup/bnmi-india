"use client";

import {
  useState,
  useEffect,
} from "react";

import { useRouter } from "next/navigation";

import { Menu } from "lucide-react";

import { account } from "@/lib/appwrite";

export default function StudentLayout({
  children,
}) {
  const [sidebarOpen, setSidebarOpen] =
    useState(true);

  const [student, setStudent] =
    useState(null);

  const [time, setTime] =
    useState("");

  const router = useRouter();

  // ========================================
  // CHECK EXISTING STUDENT SESSION
  // ========================================

  useEffect(() => {
    const data =
      localStorage.getItem("student");

    if (!data) {
      router.push("/student/login");
    } else {
      setStudent(JSON.parse(data));
    }

    // Live date and time

    const interval = setInterval(() => {
      const now = new Date();

      setTime(now.toLocaleString());
    }, 1000);

    return () => clearInterval(interval);
  }, [router]);

  // ========================================
  // SIGN OUT
  // ========================================

const handleSignOut = async () => {
  try {
    const response = await fetch(
      "/api/student/session",
      {
        method: "DELETE",

        credentials: "same-origin",
      }
    );

    if (!response.ok) {
      throw new Error("Sign out failed.");
    }

    localStorage.removeItem("student");

    localStorage.removeItem("course");

    localStorage.removeItem("certificateStudent");

    localStorage.removeItem("marksheetStudent");

    router.replace("/student/login");

  } catch (error) {
    alert(
      "Unable to sign out. Please try again."
    );
  }
};
  if (!student) {
    return null;
  }

  // ========================================
  // STUDENT DASHBOARD LAYOUT
  // ========================================

  return (
    <div className="flex h-screen bg-gray-100">

      {/* SIDEBAR */}

      <div
        className={`
          bg-gradient-to-b
          from-[#2d2a1f]
          to-[#3b3727]
          text-white
          ${
            sidebarOpen
              ? "w-64"
              : "w-16"
          }
          transition-all
          duration-300
        `}
      >
        <div className="p-4 text-center border-b border-gray-600">
          <h1 className="text-lg font-bold">
            Student Panel
          </h1>
        </div>

        {/* NAVIGATION */}

        <nav className="p-3 space-y-2 text-sm">
          <SidebarItem
            label="Dashboard"
            onClick={() =>
              router.push(
                "/student/dashboard"
              )
            }
          />

          <SidebarItem
            label="My Courses"
            onClick={() =>
              router.push(
                "/student/my-courses"
              )
            }
          />

          <SidebarItem
            label="Explore Courses"
            onClick={() =>
              router.push(
                "/student/explore-courses"
              )
            }
          />

          <SidebarItem
            label="Practice MCQ"
            onClick={() =>
              router.push(
                "/student/question"
              )
            }
          />

          <SidebarItem
  label="Results & Documents"
  onClick={() =>
    router.push(
      "/student/exam"
    )
  }
/>

          <SidebarItem
            label="Attendance"
          />

          <SidebarItem
            label="Online Exams"
            onClick={() =>
              router.push(
                "/student/exam"
              )
            }
          />

          <SidebarItem
            label="Support"
          />

          <SidebarItem
            label="Sign out"
            onClick={handleSignOut}
          />
        </nav>
      </div>

      {/* MAIN CONTENT AREA */}

      <div className="flex-1 flex flex-col min-w-0">

        {/* TOP BAR */}

        <div className="bg-[#8a9a00] text-white flex items-center justify-between px-6 py-3 shadow">
          <div className="flex items-center gap-3">
            <Menu
              className="cursor-pointer"
              onClick={() =>
                setSidebarOpen(
                  !sidebarOpen
                )
              }
            />

            <h2 className="font-semibold">
              Student Dashboard
            </h2>
          </div>

          <div className="flex items-center gap-4 text-sm">
            <span>{time}</span>

            <div className="flex items-center gap-2">
              <div className="w-8 h-8 bg-white rounded-full" />

              <span>
                {student.studentName}
              </span>
            </div>
          </div>
        </div>

        {/* PAGE CONTENT */}

        <div className="p-6 overflow-y-auto flex-1">
          {children}
        </div>
      </div>
    </div>
  );
}

// ==========================================
// SIDEBAR ITEM COMPONENT
// ==========================================

function SidebarItem({
  label,
  onClick,
}) {
  return (
    <div
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={(event) => {
        if (
          event.key === "Enter" ||
          event.key === " "
        ) {
          event.preventDefault();

          onClick?.();
        }
      }}
      className="p-3 rounded-lg hover:bg-white/10 cursor-pointer transition"
    >
      {label}
    </div>
  );
}