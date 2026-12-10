"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import {
  GraduationCap,
  UserRound,
  LockKeyhole,
  Eye,
  EyeOff,
  Loader2,
  ArrowRight,
} from "lucide-react";

export default function StudentLogin() {
  const router = useRouter();

  const [form, setForm] = useState({
    username: "",
    password: "",
  });

  const [loading, setLoading] =
    useState(false);

  const [showPassword, setShowPassword] =
    useState(false);

  const [error, setError] =
    useState("");

  // ========================================
  // STUDENT LOGIN
  // ========================================

  const handleLogin = async (e) => {
    e.preventDefault();

    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        "/api/student/session",
        {
          method: "POST",

          headers: {
            "Content-Type": "application/json",
          },

          credentials: "same-origin",

          body: JSON.stringify({
            username: form.username,
            password: form.password,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || "Login failed."
        );
      }

      // Preserve compatibility with the
      // existing student dashboard and exams.

      localStorage.setItem(
        "student",
        JSON.stringify(data.student)
      );

      // Redirect to existing dashboard

      router.replace("/student/dashboard");

    } catch (error) {
      setError(error.message);

    } finally {
      setLoading(false);
    }
  };

  // ========================================
  // PAGE DESIGN
  // ========================================

  return (
    <main className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[#242218] via-[#3b3727] to-[#51472d] p-5">

      <div className="w-full max-w-md">

        {/* LOGIN CARD */}

        <form
          onSubmit={handleLogin}
          className="bg-white rounded-3xl shadow-2xl p-8 md:p-10"
        >

          {/* LOGO ICON */}

          <div className="flex justify-center mb-5">
            <div className="bg-[#51472d] text-white rounded-2xl p-4 shadow-lg">
              <GraduationCap size={38} />
            </div>
          </div>

          {/* TITLE */}

          <div className="text-center mb-8">
            <p className="text-sm font-semibold text-[#8a9a00] tracking-widest">
              BNMI STUDENT PORTAL
            </p>

            <h1 className="text-3xl font-bold text-slate-900 mt-2">
              Welcome back
            </h1>

            <p className="text-sm text-slate-500 mt-2">
              Sign in using the credentials
              provided by your institute.
            </p>
          </div>

          {/* ERROR MESSAGE */}

          {error && (
            <div
              role="alert"
              className="mb-5 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
            >
              {error}
            </div>
          )}

          {/* USERNAME */}

          <div className="mb-5">
            <label className="block text-sm font-semibold text-slate-700 mb-2">
              Username
            </label>

            <div className="relative">

              <UserRound
                size={19}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />

              <input
                type="text"
                required
                autoComplete="username"
                disabled={loading}
                value={form.username}
                onChange={(e) =>
                  setForm((previous) => ({
                    ...previous,

                    username: e.target.value,
                  }))
                }
                placeholder="Enter your username"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 pl-11 pr-4 py-3 text-slate-900 outline-none focus:ring-2 focus:ring-[#8a9a00]"
              />

            </div>
          </div>

          {/* PASSWORD */}

          <div className="mb-6">
            <label className="block text-sm font-semibold text-slate-700 mb-2">
              Password
            </label>

            <div className="relative">

              <LockKeyhole
                size={19}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />

              <input
                type={
                  showPassword
                    ? "text"
                    : "password"
                }
                required
                autoComplete="current-password"
                disabled={loading}
                value={form.password}
                onChange={(e) =>
                  setForm((previous) => ({
                    ...previous,

                    password: e.target.value,
                  }))
                }
                placeholder="Enter your password"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 pl-11 pr-12 py-3 text-slate-900 outline-none focus:ring-2 focus:ring-[#8a9a00]"
              />

              {/* SHOW PASSWORD */}

              <button
                type="button"
                aria-label={
                  showPassword
                    ? "Hide password"
                    : "Show password"
                }
                onClick={() =>
                  setShowPassword(
                    (previous) => !previous
                  )
                }
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500"
              >
                {showPassword ? (
                  <EyeOff size={20} />
                ) : (
                  <Eye size={20} />
                )}
              </button>

            </div>
          </div>

          {/* LOGIN BUTTON */}

          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#51472d] hover:bg-[#3b3727] text-white py-3.5 font-semibold transition-all duration-200 disabled:opacity-60"
          >

            {loading ? (
              <>
                <Loader2
                  size={20}
                  className="animate-spin"
                />

                Signing in...
              </>
            ) : (
              <>
                Sign in

                <ArrowRight size={19} />
              </>
            )}

          </button>

          {/* SUPPORT MESSAGE */}

          <div className="mt-6 text-center border-t pt-5">
            <p className="text-xs text-slate-500">
              Forgot your username or password?
            </p>

            <p className="text-sm font-medium text-[#51472d] mt-1">
              Contact your registered institute.
            </p>
          </div>

        </form>

        {/* FOOTER */}

        <p className="text-center text-sm text-white/60 mt-5">
          BNMI Student & Learning Portal
        </p>

      </div>
    </main>
  );
}