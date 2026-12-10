"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import { useParams } from "next/navigation";

import Link from "next/link";

import {
  api,
  checkout,
  money,
} from "@/lib/learning-client";

import {
  Lock,
  PlayCircle,
  CheckCircle,
} from "lucide-react";

export default function CourseDetail() {
  const { id } = useParams();

  const [data, setData] = useState(null);
  const [selected, setSelected] = useState(null);
  const [player, setPlayer] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const video = useRef(null);
  const sequence = useRef(0);
  const resume = useRef(0);

  // ========================================
  // LOAD COURSE DETAILS
  // ========================================

  const load = useCallback(async () => {
    const d = await api(
      `?action=detail&id=${encodeURIComponent(id)}`
    );

    setData(d);

    return d;
  }, [id]);

  useEffect(() => {
    load().catch((e) => {
      setError(e.message);
    });
  }, [load]);

  // ========================================
  // PLAY SELECTED LESSON
  // ========================================

  async function play(
    l,
    refresh = false
  ) {
    const seq = ++sequence.current;

    setError("");

    if (l.locked) {
      setError(
        "Purchase this course to unlock the premium lessons."
      );

      return;
    }

    resume.current = refresh
      ? video.current?.currentTime || 0
      : 0;

    setSelected(l);
    setPlayer(null);

    try {
      const p = await api("", {
        action: "play",
        courseId: id,
        lessonId: l.id,
      });

      if (seq === sequence.current) {
        setPlayer(p);
      }
    } catch (e) {
      if (seq === sequence.current) {
        setError(e.message);
      }
    }
  }

  // ========================================
  // COMPLETE LESSON
  // ========================================

  async function complete() {
    if (
      !selected ||
      !data?.signedIn
    ) {
      return;
    }

    try {
      await api(
        "",
        {
          action: "complete",
          courseId: id,
          lessonId: selected.id,
        },
        true
      );

      await load();
    } catch (e) {
      setError(e.message);
    }
  }

  // ========================================
  // BUY COURSE
  // ========================================

  async function buy() {
    setBusy(true);
    setError("");

    try {
      const order = await api(
        "",
        {
          action: "order",
          courseId: id,
        },
        true
      );

      // Already purchased

      if (order.owned) {
        await load();

        setBusy(false);

        return;
      }

      const Razorpay = await checkout();

      const widget = new Razorpay({
        key: order.key,
        amount: order.amount,
        currency: "INR",
        name: "BNMI Learning",
        description: data.course.title,
        order_id: order.orderId,

        // Verify successful payment

        handler: async (r) => {
          try {
            await api(
              "",
              {
                action: "verify",
                courseId: id,

                orderId:
                  r.razorpay_order_id,

                paymentId:
                  r.razorpay_payment_id,

                signature:
                  r.razorpay_signature,
              },
              true
            );

            await load();
          } catch (e) {
            setError(
              `${e.message} Use Restore payment before paying again.`
            );
          } finally {
            setBusy(false);
          }
        },

        // Handle payment window closing

        modal: {
          ondismiss: () => {
            setBusy(false);

            load().catch(() => {});
          },
        },
      });

      widget.on(
        "payment.failed",
        () => {
          setError(
            "Payment did not complete. If debited, use Restore payment."
          );
        }
      );

      widget.open();
    } catch (e) {
      setError(e.message);

      setBusy(false);
    }
  }

  // ========================================
  // RESTORE PAYMENT
  // ========================================

  async function recover() {
    setBusy(true);
    setError("");

    try {
      await api(
        "",
        {
          action: "recover",
          courseId: id,
        },
        true
      );

      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  // ========================================
  // LOADING STATE
  // ========================================

  if (!data) {
    return (
      <p role="status">
        {error || "Loading course..."}
      </p>
    );
  }

  const c = data.course;

  const count = data.lessons.filter(
    (l) => l.completed
  ).length;

  // ========================================
  // PAGE DESIGN
  // ========================================

  return (
    <main className="space-y-5 text-slate-900">

      {/* BACK BUTTON */}

      <Link
        className="text-sm underline"
        href="/student/explore-courses"
      >
        ← Explore Courses
      </Link>

      {/* COURSE HEADER */}

      <header className="rounded-2xl bg-[#2d2a1f] p-6 text-white">
        <p className="text-sm text-amber-200">
          {c.category} · {c.instructor}
        </p>

        <h1 className="mt-2 text-3xl font-bold">
          {c.title}
        </h1>

        <p className="mt-3 max-w-3xl whitespace-pre-wrap text-gray-200">
          {c.description}
        </p>

        {/* PRICE AND PURCHASE BUTTONS */}

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <span className="text-xl font-bold">
            {c.owned
              ? "Purchased"
              : c.pricePaise
              ? money(
                  c.pending
                    ? c.pendingAmount
                    : c.pricePaise
                )
              : "Free course"}
          </span>

          {!c.owned && c.pricePaise > 0 && (
            data.signedIn ? (
              <button
                disabled={busy}
                onClick={buy}
                className="rounded-lg bg-amber-300 px-4 py-2 font-bold text-black disabled:opacity-50"
              >
                {busy
                  ? "Processing..."
                  : c.pending
                  ? "Continue checkout"
                  : "Buy full course"}
              </button>
            ) : (
              <Link
                href="/student/learning-login"
                className="rounded-lg bg-amber-300 px-4 py-2 font-bold text-black"
              >
                Sign in to buy
              </Link>
            )
          )}

          {c.pending && (
            <button
              disabled={busy}
              onClick={recover}
              className="rounded-lg border px-3 py-2 text-sm"
            >
              Restore payment
            </button>
          )}
        </div>

        {c.pending && (
          <p className="mt-2 text-xs text-gray-300">
            Your existing checkout retains
            its original quoted price.
          </p>
        )}
      </header>

      {/* ERROR MESSAGE */}

      {error && (
        <p
          role="alert"
          className="rounded-lg bg-red-100 p-3 text-red-800"
        >
          {error}
        </p>
      )}

      {/* VIDEO PLAYER AND CURRICULUM */}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">

        {/* VIDEO PLAYER */}

        <section className="overflow-hidden rounded-xl bg-white shadow">
          <div className="aspect-video bg-black">
            {player ? (
              player.source === "upload" ? (

                /* UPLOADED VIDEO */

                <video
                  key={player.url}
                  ref={video}
                  controls
                  playsInline
                  preload="metadata"
                  className="h-full w-full"
                  src={player.url}
                  onLoadedMetadata={() => {
                    if (resume.current > 0) {
                      video.current.currentTime =
                        Math.min(
                          resume.current,
                          video.current.duration ||
                            resume.current
                        );
                    }
                  }}
                  onEnded={complete}
                  onError={() => {
                    setError(
                      "Video could not play. Try refreshing the playback link."
                    );
                  }}
                />
              ) : (

                /* YOUTUBE VIDEO OR PLAYLIST */

                <iframe
                  title={
                    selected?.title ||
                    "YouTube player"
                  }
                  src={player.url}
                  className="h-full w-full border-0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allowFullScreen
                />
              )
            ) : (

              /* DEFAULT INTRODUCTION */

              <div className="flex h-full items-center justify-center text-white">
                <button
                  className="flex items-center gap-2"
                  onClick={() => {
                    if (data.lessons[0]) {
                      play(data.lessons[0]);
                    }
                  }}
                >
                  <PlayCircle />

                  Watch introduction
                </button>
              </div>
            )}
          </div>

          {/* CURRENT VIDEO DETAILS */}

          <div className="p-5">
            <h2 className="text-xl font-bold">
              {selected?.title ||
                "Course introduction"}
            </h2>

            <div className="mt-3 flex flex-wrap gap-3">
              {selected && data.signedIn && (
                <button
                  onClick={complete}
                  className="rounded-lg border px-3 py-2 text-sm"
                >
                  Mark complete
                </button>
              )}

              {player?.source === "upload" && (
                <button
                  onClick={() =>
                    play(selected, true)
                  }
                  className="rounded-lg border px-3 py-2 text-sm"
                >
                  Refresh playback link
                </button>
              )}
            </div>

            <p className="mt-3 text-xs text-slate-500">
              YouTube resources are free and use
              YouTube's own player and playlist
              controls.{" "}

              <a
                className="underline"
                href="https://www.youtube.com/t/terms"
                target="_blank"
                rel="noreferrer"
              >
                YouTube terms
              </a>
              .
            </p>
          </div>
        </section>

        {/* COURSE LESSON LIST */}

        <aside className="rounded-xl bg-white p-4 shadow">
          <h2 className="font-bold">
            Course content · {data.lessons.length} lessons
          </h2>

          {/* COURSE PROGRESS */}

          {data.signedIn && (
            <div className="mt-3">
              <div className="text-xs text-slate-500">
                {count}/{data.lessons.length} completed
              </div>

              <progress
                className="w-full"
                max={data.lessons.length || 1}
                value={count}
              />
            </div>
          )}

          {/* LESSON BUTTONS */}

          <div className="mt-3 space-y-2">
            {data.lessons.map((l, i) => (
              <button
                key={l.id}
                onClick={() => play(l)}
                className={`
                  flex w-full items-center gap-3
                  rounded-lg border p-3 text-left
                  ${
                    selected?.id === l.id
                      ? "border-indigo-600 bg-indigo-50"
                      : "border-slate-200"
                  }
                `}
              >
                {/* LESSON ICON */}

                <span className="shrink-0">
                  {l.completed ? (
                    <CheckCircle size={19} />
                  ) : l.locked ? (
                    <Lock size={19} />
                  ) : (
                    <PlayCircle size={19} />
                  )}
                </span>

                {/* LESSON TITLE AND STATUS */}

                <span>
                  <span className="block text-sm font-semibold">
                    {i + 1}. {l.title}
                  </span>

                  <span className="text-xs text-slate-500">
                    {l.locked
                      ? "Premium · locked"
                      : l.source === "playlist"
                      ? "Free YouTube playlist"
                      : l.free
                      ? "Free resource"
                      : "Premium lesson"}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </aside>
      </div>
    </main>
  );
}