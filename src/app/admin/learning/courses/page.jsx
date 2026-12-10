"use client";

import {
  useEffect,
  useRef,
  useState,
} from "react";

import Link from "next/link";

import {
  account,
  storage,
  ID,
} from "@/lib/appwrite";

import {
  Permission,
  Role,
} from "appwrite";

import {
  adminApi,
  money,
} from "@/lib/learning-client";

// ==========================================
// DEFAULT VALUES
// ==========================================

const blank = {
  title: "",
  description: "",
  category: "",
  instructor: "",
  thumbnail: "",
  price: "",
  admissionRefs: "",
  status: "draft",
};

const input =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900";

const button =
  "rounded-lg bg-indigo-700 px-4 py-2 font-semibold text-white disabled:opacity-50";

// ==========================================
// ADMIN LEARNING COMPONENT
// ==========================================

export default function LearningAdmin() {
  const [courses, setCourses] = useState([]);
  const [form, setForm] = useState(blank);
  const [rows, setRows] = useState([]);
  const [bucket, setBucket] = useState("");

  const [mode, setMode] = useState("youtube");
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [files, setFiles] = useState([]);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [progress, setProgress] = useState("");

  const fileInput = useRef(null);

  // ========================================
  // FETCH ALL COURSES
  // ========================================

  async function refresh() {
    const r = await adminApi();

    setCourses(r.courses);
    setBucket(r.bucketId);

    return r.courses;
  }

  // ========================================
  // SELECT AN EXISTING COURSE
  // ========================================

  async function select(c) {
    setForm({
      id: c.$id,
      title: c.title,
      description: c.description,
      category: c.category,
      instructor: c.instructor,
      thumbnail: c.thumbnail || "",
      price: String(c.pricePaise / 100),

      admissionRefs:
        (c.admissionRefs || []).join(", "),

      status: c.status,
    });

    const result = await adminApi(
      `?courseId=${encodeURIComponent(c.$id)}`
    );

    setRows(result.lessons);
  }

  useEffect(() => {
    refresh().catch((e) => {
      setError(e.message);
    });
  }, []);

  // ========================================
  // LOADING AND ERROR HANDLER
  // ========================================

  async function run(fn) {
    setBusy(true);
    setError("");
    setNotice("");

    try {
      await fn();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
      setProgress("");
    }
  }

  // ========================================
  // FORM INPUT HANDLER
  // ========================================

  function set(k, v) {
    setForm((f) => ({
      ...f,
      [k]: v,
    }));
  }

  // ========================================
  // SAVE COURSE
  // ========================================

  async function save(e) {
    e.preventDefault();

    await run(async () => {
      const r = await adminApi("", {
        ...form,
        action: "saveCourse",
      });

      await refresh();
      await select(r.course);

      setNotice("Course saved.");
    });
  }

  // ========================================
  // ADD YOUTUBE OR UPLOADED VIDEO
  // ========================================

  async function add(e) {
    e.preventDefault();

    await run(async () => {
      if (!form.id) {
        throw new Error(
          "Save the course first."
        );
      }

      // YouTube video or playlist

      if (mode === "youtube") {
        await adminApi("", {
          action: "addLesson",
          courseId: form.id,
          title,
          youtubeUrl: url,
          source: "youtube",
        });

        setTitle("");
        setUrl("");
      } else {
        // Manual video uploads

        if (!files.length) {
          throw new Error(
            "Select one or more videos."
          );
        }

        const user = await account.get();

        for (
          let i = 0;
          i < files.length;
          i++
        ) {
          const file = files[i];

          if (
            !/\.(mp4|webm)$/i.test(file.name)
          ) {
            throw new Error(
              "Only MP4 and WebM are supported."
            );
          }

          const fileId = ID.unique();

          setProgress(
            `Uploading ${i + 1}/${files.length}: ${file.name}`
          );

          // Upload directly to Appwrite

          const uploaded =
            await storage.createFile(
              bucket,
              fileId,
              file,

              [
                Permission.read(
                  Role.user(user.$id)
                ),

                Permission.update(
                  Role.user(user.$id)
                ),

                Permission.delete(
                  Role.user(user.$id)
                ),
              ],

              (p) => {
                setProgress(
                  `Uploading ${i + 1}/${files.length}: ${Math.round(p.progress)}%`
                );
              }
            );

          // Create lesson after upload

          await adminApi("", {
            action: "addLesson",
            courseId: form.id,

            title:
              files.length === 1 &&
              title.trim()
                ? title
                : file.name.replace(
                    /\.[^.]+$/,
                    ""
                  ),

            source: "upload",

            fileId: uploaded.$id,
          });

          const updated = await adminApi(
            `?courseId=${encodeURIComponent(form.id)}`
          );

          setRows(updated.lessons);
        }

        setFiles([]);

        if (fileInput.current) {
          fileInput.current.value = "";
        }

        setTitle("");
      }

      const updated = await adminApi(
        `?courseId=${encodeURIComponent(form.id)}`
      );

      setRows(updated.lessons);

      setNotice("Lessons added.");
    });
  }

  // ========================================
  // RENAME LESSON
  // ========================================

  async function rename(l) {
    const newTitle = window.prompt(
      "Lesson title",
      l.title
    );

    if (!newTitle) {
      return;
    }

    await run(async () => {
      await adminApi("", {
        action: "renameLesson",
        id: l.$id,
        title: newTitle,
      });

      const updated = await adminApi(
        `?courseId=${encodeURIComponent(form.id)}`
      );

      setRows(updated.lessons);
    });
  }

  // ========================================
  // REMOVE LESSON
  // ========================================

  async function remove(l) {
    const confirmed = window.confirm(
      "Remove this lesson from the course? The storage file is retained."
    );

    if (!confirmed) {
      return;
    }

    await run(async () => {
      await adminApi("", {
        action: "deleteLesson",
        id: l.$id,
      });

      const updated = await adminApi(
        `?courseId=${encodeURIComponent(form.id)}`
      );

      setRows(updated.lessons);
    });
  }

  // ========================================
  // PAGE DESIGN
  // ========================================

  return (
    <main className="min-h-screen bg-slate-100 p-4 md:p-8 text-slate-900">

      {/* HEADER */}

      <header className="mb-6 rounded-2xl bg-slate-900 p-6 text-white">
        <Link
          href="/admin/dashboard"
          className="text-sm text-indigo-200"
        >
          ← Admin dashboard
        </Link>

        <h1 className="mt-2 text-3xl font-bold">
          BNMI Learning Studio
        </h1>

        <p className="mt-2 text-slate-300">
          Create courses, manage curriculum
          and publish premium lessons.
        </p>
      </header>

      {/* ERROR MESSAGE */}

      {error && (
        <div
          role="alert"
          className="mb-4 rounded-lg bg-red-100 p-3 text-red-800"
        >
          {error}
        </div>
      )}

      {/* SUCCESS MESSAGE */}

      {notice && (
        <div
          role="status"
          className="mb-4 rounded-lg bg-green-100 p-3 text-green-800"
        >
          {notice}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[280px_1fr]">

        {/* COURSE SIDEBAR */}

        <aside className="rounded-2xl bg-white p-4 shadow-sm">
          <button
            disabled={busy}
            className={`${button} w-full`}
            onClick={() => {
              setForm(blank);
              setRows([]);
              setTitle("");
              setUrl("");
              setFiles([]);
            }}
          >
            + New course
          </button>

          <div className="mt-4 space-y-2">
            {courses.map((c) => (
              <button
                key={c.$id}
                disabled={busy}
                onClick={() =>
                  run(() => select(c))
                }
                className={`
                  w-full rounded-lg border p-3 text-left
                  ${
                    form.id === c.$id
                      ? "border-indigo-600 bg-indigo-50"
                      : "border-slate-200"
                  }
                `}
              >
                <div className="font-bold">
                  {c.title}
                </div>

                <div className="text-xs text-slate-500">
                  {c.status} · {money(c.pricePaise)}
                </div>
              </button>
            ))}
          </div>
        </aside>

        {/* MAIN CONTENT */}

        <section className="space-y-5">

          {/* CREATE / EDIT COURSE FORM */}

          <form
            onSubmit={save}
            className="rounded-2xl bg-white p-5 shadow-sm"
          >
            <h2 className="mb-4 text-xl font-bold">
              {form.id
                ? "Edit course"
                : "Create course"}
            </h2>

            <div className="grid gap-4 md:grid-cols-2">
              {[
                ["title", "Course name"],
                ["category", "Category"],
                ["instructor", "Instructor"],
                ["price", "Price (₹)"],
                [
                  "thumbnail",
                  "Thumbnail HTTPS URL",
                ],
                [
                  "admissionRefs",
                  "Admission course names/codes (comma separated)",
                ],
              ].map(([k, label]) => (
                <label
                  key={k}
                  className="text-sm font-medium"
                >
                  {label}

                  <input
                    className={`${input} mt-1`}
                    required={[
                      "title",
                      "category",
                      "instructor",
                      "price",
                    ].includes(k)}
                    type={
                      k === "price"
                        ? "number"
                        : "text"
                    }
                    min={
                      k === "price"
                        ? 0
                        : undefined
                    }
                    step={
                      k === "price"
                        ? "0.01"
                        : undefined
                    }
                    value={form[k] ?? ""}
                    onChange={(e) =>
                      set(k, e.target.value)
                    }
                  />
                </label>
              ))}

              {/* DESCRIPTION */}

              <label className="md:col-span-2 text-sm font-medium">
                Description

                <textarea
                  required
                  rows={4}
                  className={`${input} mt-1`}
                  value={form.description ?? ""}
                  onChange={(e) =>
                    set(
                      "description",
                      e.target.value
                    )
                  }
                />
              </label>

              {/* COURSE STATUS */}

              <label className="text-sm font-medium">
                Status

                <select
                  className={`${input} mt-1`}
                  value={form.status}
                  onChange={(e) =>
                    set(
                      "status",
                      e.target.value
                    )
                  }
                >
                  <option value="draft">
                    Draft
                  </option>

                  {form.id && (
                    <option value="published">
                      Published
                    </option>
                  )}
                </select>
              </label>
            </div>

            <p className="my-3 text-sm text-slate-500">
              The first lesson is free.
              YouTube resources are always free.
              Premium courses need an uploaded
              lesson after the introduction.
            </p>

            <button
              disabled={busy}
              className={button}
            >
              Save course
            </button>
          </form>

          {/* COURSE CURRICULUM */}

          {form.id && (
            <section className="rounded-2xl bg-white p-5 shadow-sm">
              <h2 className="text-xl font-bold">
                Curriculum ({rows.length})
              </h2>

              <div className="mt-4 space-y-2">
                {rows.map((l, i) => (
                  <div
                    key={l.$id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3"
                  >
                    <div>
                      <b>
                        {i + 1}. {l.title}
                      </b>

                      <p className="text-xs text-slate-500">
                        {l.source} ·{" "}

                        {i === 0
                          ? "Free introduction"
                          : l.source === "upload" &&
                            Number(form.price) > 0
                          ? "Premium"
                          : "Free resource"}
                      </p>
                    </div>

                    <div className="flex gap-3 text-sm">
                      <button
                        disabled={busy}
                        type="button"
                        onClick={() => rename(l)}
                      >
                        Rename
                      </button>

                      <button
                        disabled={
                          busy ||
                          form.status === "published"
                        }
                        className="text-red-700 disabled:opacity-40"
                        type="button"
                        onClick={() => remove(l)}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* ADD LESSON FORM */}

              <form
                onSubmit={add}
                className="mt-6 space-y-3 border-t pt-5"
              >
                <h3 className="font-bold">
                  Add more lessons
                </h3>

                <label className="block text-sm">
                  Source

   <select
  className={input}
  value={mode}
  disabled={busy}
  onChange={(e) => {
    setMode(e.target.value);

    // Clear previous video source
    setUrl("");
    setFiles([]);
    setTitle("");

    // Clear previous messages
    setError("");
    setNotice("");

    if (fileInput.current) {
      fileInput.current.value = "";
    }
  }}
>
  <option value="youtube">
    YouTube video or playlist link
  </option>

  <option value="upload">
    Upload MP4 / WebM videos
  </option>
</select>
                </label>

                {/* LESSON TITLE */}

                <label className="block text-sm">
                  Lesson title{" "}

                  {mode === "upload"
                    ? "(optional; defaults to file name)"
                    : ""}

                  <input
                    required={mode === "youtube"}
                    className={input}
                    value={title ?? ""}
                    onChange={(e) =>
                      setTitle(e.target.value)
                    }
                  />
                </label>

               {/* VIDEO SOURCE */}

{mode === "youtube" ? (
  <input
    key="youtube-url-input"
    required
    type="url"
    className={input}
    placeholder="Enter YouTube video or playlist URL"
    value={url ?? ""}
    onChange={(e) =>
      setUrl(e.target.value)
    }
  />
) : (
  <input
    key="video-file-input"
    ref={fileInput}
    type="file"
    multiple
    accept="video/mp4,video/webm,.mp4,.webm"
    className={input}
    onChange={(e) => {
      const selectedFiles = Array.from(
        e.target.files || []
      );

      setFiles(selectedFiles);
    }}
  />
)}

                <p className="text-sm text-slate-500">
                  Multiple files are added in the
                  order selected. For a paid course
                  with one long video, add a short
                  free introduction first.
                </p>

                {/* UPLOAD PROGRESS */}

                {progress && (
                  <p
                    role="status"
                    className="text-indigo-700"
                  >
                    {progress}
                  </p>
                )}

                <button
                  disabled={busy}
                  className={button}
                >
                  {busy
                    ? "Working..."
                    : "Add lesson(s)"}
                </button>
              </form>
            </section>
          )}
        </section>
      </div>
    </main>
  );
}