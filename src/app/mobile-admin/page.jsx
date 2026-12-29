"use client";

import {
  useEffect,
  useState,
} from "react";

import {
  Client,
  Account,
  Storage,
  ID,
  Query,
} from "appwrite";

const BUCKET_ID = "bnmi_home";

const ENDPOINT =
  process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT
    ?.replace(/\/+$/, "");

const PROJECT_ID =
  process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID;

const ADMIN_ID =
  process.env.NEXT_PUBLIC_BNMI_HOME_ADMIN_ID;

const SLOTS = {
  hero: "Welcome Banner",
  studio: "Fashion Banner",
  lab: "Computer Banner & About",

  computer: "Computer Courses",
  beauty: "Beauty & Makeup",
  marketing: "Digital Marketing",
  fashion: "Fashion Designing",
  mobile: "Mobile Repairing",
  english: "Spoken English",
  tailoring: "Tailoring",
  hair: "Hair & Salon",
  laptop: "Laptop Repairing",
  skills: "Skill Development",
};

const isBanner = (id) =>
  [
    "hero",
    "studio",
    "lab",
  ].includes(id);

/* =========================================
   ADMIN AUTHENTICATION
========================================= */

async function getStorage() {
  if (
    !ENDPOINT ||
    !PROJECT_ID ||
    !ADMIN_ID
  ) {
    throw new Error(
      "Missing Appwrite environment variables."
    );
  }

  const client = new Client()
    .setEndpoint(ENDPOINT)
    .setProject(PROJECT_ID);

  const account = new Account(client);

  const user = await account.get();

  if (user.$id !== ADMIN_ID) {
    throw new Error(
      "Only the authorised administrator can access this page."
    );
  }

  return new Storage(client);
}

/* =========================================
   GET ALL IMAGES
========================================= */

async function fetchImages(storage) {
  const result = {};

  let cursor = null;

  do {
    const queries = [
      Query.limit(100),
      Query.orderDesc("$createdAt"),
    ];

    if (cursor) {
      queries.push(
        Query.cursorAfter(cursor)
      );
    }

    const response =
      await storage.listFiles(
        BUCKET_ID,
        queries
      );

    for (const file of response.files) {
      const key =
        file.name.split("--")[0];

      if (
        Object.prototype.hasOwnProperty.call(
          SLOTS,
          key
        ) &&
        file.name.startsWith(
          key + "--"
        )
      ) {
        if (!result[key]) {
          result[key] = [];
        }

        result[key].push(file);
      }
    }

    cursor =
      response.files.length === 100
        ? response.files[99].$id
        : null;

  } while (cursor);

  return result;
}

/* =========================================
   GET IMAGE SOURCE
========================================= */

function imageURL(id, images) {
  const file = images[id]?.[0];

  if (file) {
    return (
      `${ENDPOINT}/storage/buckets/` +
      `${BUCKET_ID}/files/${file.$id}` +
      `/view?project=${PROJECT_ID}`
    );
  }

  return (
    `/bnmi-defaults/${id}` +
    (isBanner(id)
      ? ".jpg"
      : ".webp")
  );
}

/* =========================================
   ADMIN PAGE
========================================= */

export default function MobileAdmin() {
  const [images, setImages] =
    useState(null);

  const [draft, setDraft] =
    useState(null);

  const [loading, setLoading] =
    useState(true);

  const [message, setMessage] =
    useState("");

  const [error, setError] =
    useState("");

  useEffect(() => {
    loadImages();
  }, []);

  useEffect(() => {
    return () => {
      if (draft?.preview) {
        URL.revokeObjectURL(
          draft.preview
        );
      }
    };
  }, [draft]);

  async function loadImages() {
    setLoading(true);

    setError("");

    try {
      const storage =
        await getStorage();

      const data =
        await fetchImages(storage);

      setImages(data);

      setMessage(
        "Select an image to update your mobile application."
      );

    } catch (err) {
      setImages(null);

      setError(
        err.message ||
          "Unable to load images."
      );

    } finally {
      setLoading(false);
    }
  }

  /* ========================================
     SELECT IMAGE
  ======================================== */

  async function selectImage(id, file) {
    if (!file) return;

    setError("");

    const allowed = [
      "image/jpeg",
      "image/png",
      "image/webp",
    ];

    if (!allowed.includes(file.type)) {
      setError(
        "Only JPG, PNG and WebP images are allowed."
      );

      return;
    }

    if (
      file.size >
      2 * 1024 * 1024
    ) {
      setError(
        "Maximum image size is 2 MB."
      );

      return;
    }

    const preview =
      URL.createObjectURL(file);

    try {
      const image = new Image();

      image.src = preview;

      await image.decode();

      if (
        image.naturalWidth *
          image.naturalHeight >
        16000000
      ) {
        throw new Error(
          "Choose an image under 16 megapixels."
        );
      }

      setDraft({
        id,
        file,
        preview,
        width: image.naturalWidth,
        height: image.naturalHeight,
      });

    } catch (err) {
      URL.revokeObjectURL(preview);

      setError(
        err.message ||
          "Invalid image."
      );
    }
  }

  /* ========================================
     PUBLISH OR RESTORE IMAGE
  ======================================== */

  async function changeImage(
    id,
    restore = false
  ) {
    if (loading) return;

    if (
      restore &&
      !window.confirm(
        `Restore the original ${SLOTS[id]} image?`
      )
    ) {
      return;
    }

    setLoading(true);

    setError("");

    let uploaded = false;

    try {
      const storage =
        await getStorage();

      const existing =
        await fetchImages(storage);

      if (
        existing[id]?.[0]?.$id !==
        images[id]?.[0]?.$id
      ) {
        throw new Error(
          "This image has changed. Refresh before editing."
        );
      }

      if (!restore) {
        const extensions = {
          "image/jpeg": "jpg",
          "image/png": "png",
          "image/webp": "webp",
        };

        const extension =
          extensions[draft.file.type];

        const file = new File(
          [draft.file],

          `${id}--${Date.now()}.${extension}`,

          {
            type: draft.file.type,
          }
        );

        await storage.createFile(
          BUCKET_ID,

          ID.unique(),

          file
        );

        uploaded = true;

        setDraft(null);
      }

      for (
        const old of existing[id] || []
      ) {
        await storage.deleteFile(
          BUCKET_ID,

          old.$id
        );
      }

      const updated =
        await fetchImages(storage);

      setImages(updated);

      setMessage(
        restore
          ? "Default image restored successfully."
          : "Image published successfully. Refresh the mobile homepage."
      );

    } catch (err) {
      setError(
        uploaded
          ? "Image uploaded. Refresh to check whether the old image was removed."
          : err.message
      );

    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-100 p-4 md:p-10">

      <div className="mx-auto max-w-7xl">

        {/* HEADER */}

        <div className="mb-8 rounded-3xl bg-gradient-to-r from-slate-900 to-blue-800 p-7 text-white shadow-lg">

          <p className="mb-3 text-xs font-bold tracking-widest text-yellow-300">
            BNMI INDIA
          </p>

          <h1 className="text-3xl font-bold">
            Mobile App Management
          </h1>

          <p className="mt-3 text-blue-100">
            Manage homepage banners and
            course posters displayed in
            your BNMI mobile application.
          </p>

          <button
            type="button"
            onClick={loadImages}
            disabled={loading}

            className="mt-5 rounded-xl bg-yellow-400 px-5 py-3 font-semibold text-slate-900 disabled:opacity-50"
          >
            {loading
              ? "Loading..."
              : "Refresh Images"}
          </button>
        </div>

        {/* SUCCESS */}

        {message && (
          <div className="mb-6 rounded-xl border border-green-200 bg-green-50 p-4 text-green-800">
            {message}
          </div>
        )}

        {/* ERROR */}

        {error && (
          <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-red-700">
            {error}
          </div>
        )}

        {/* IMAGE SECTIONS */}

        {images &&
          [true, false].map(
            (banner) => (
              <section
                key={String(banner)}
                className="mb-12"
              >
                <h2 className="mb-2 text-2xl font-bold text-slate-900">
                  {banner
                    ? "Homepage Banners"
                    : "Course Posters"}
                </h2>

                <p className="mb-6 text-sm text-slate-500">
                  {banner
                    ? "Recommended size 1600 × 900 pixels. Keep the left side clear for text."
                    : "Recommended size 600 × 1000 pixels. Include the course title."}
                </p>

                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">

                  {Object.entries(SLOTS)
                    .filter(
                      ([id]) =>
                        isBanner(id) ===
                        banner
                    )

                    .map(([id, title]) => (
                      <article
                        key={id}

                        className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl"
                      >
                        <div className="mb-4 overflow-hidden rounded-2xl bg-slate-50">

                          <img
                            src={imageURL(
                              id,
                              images
                            )}

                            alt={title}

                            className={
                              banner
                                ? "h-48 w-full object-cover"
                                : "h-64 w-full object-contain"
                            }
                          />
                        </div>

                        <h3 className="text-lg font-bold text-slate-900">
                          {title}
                        </h3>

                        <span
                          className={
                            images[id]
                              ? "mt-2 inline-block rounded-full bg-green-100 px-3 py-1 text-xs font-semibold text-green-700"
                              : "mt-2 inline-block rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-700"
                          }
                        >
                          {images[id]
                            ? "Published"
                            : "Default Image"}
                        </span>

                        <label className="mt-5 block cursor-pointer rounded-xl bg-blue-700 px-4 py-3 text-center font-semibold text-white transition hover:bg-blue-800">

                          Change Image

                          <input
                            type="file"

                            accept="image/jpeg,image/png,image/webp"

                            className="hidden"

                            disabled={
                              loading ||
                              !!draft
                            }

                            onChange={(
                              event
                            ) => {
                              selectImage(
                                id,

                                event.target
                                  .files[0]
                              );

                              event.target.value =
                                "";
                            }}
                          />
                        </label>

                        {images[id] && (
                          <button
                            type="button"

                            disabled={
                              loading ||
                              !!draft
                            }

                            onClick={() =>
                              changeImage(
                                id,
                                true
                              )
                            }

                            className="mt-3 w-full rounded-xl bg-red-50 px-4 py-3 font-semibold text-red-600 hover:bg-red-100"
                          >
                            Restore Default
                          </button>
                        )}
                      </article>
                    ))}
                </div>
              </section>
            )
          )}

        {/* PREVIEW MODAL */}

        {draft && (
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 p-4">

            <div
              role="dialog"
              aria-modal="true"
              aria-label="Preview image"

              className="max-h-[90vh] w-full max-w-lg overflow-auto rounded-3xl bg-white p-6 shadow-2xl"
            >
              <h2 className="mb-4 text-2xl font-bold text-slate-900">
                Preview Image
              </h2>

              <p className="mb-4 text-slate-600">
                {SLOTS[draft.id]}
              </p>

              <img
                src={draft.preview}
                alt="Preview"

                className="max-h-80 w-full rounded-2xl bg-slate-100 object-contain"
              />

              <p className="mt-3 text-sm text-slate-500">
                {draft.width} × {draft.height}
                {" pixels"}
              </p>

              {error && (
                <p className="mt-3 text-sm text-red-600">
                  {error}
                </p>
              )}

              <div className="mt-6 flex gap-3">

                <button
                  type="button"

                  disabled={loading}

                  onClick={() =>
                    setDraft(null)
                  }

                  className="flex-1 rounded-xl bg-slate-200 py-3 font-semibold text-slate-800"
                >
                  Cancel
                </button>

                <button
                  type="button"

                  disabled={loading}

                  onClick={() =>
                    changeImage(
                      draft.id
                    )
                  }

                  className="flex-1 rounded-xl bg-blue-700 py-3 font-semibold text-white disabled:opacity-50"
                >
                  {loading
                    ? "Publishing..."
                    : "Publish Image"}
                </button>

              </div>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}