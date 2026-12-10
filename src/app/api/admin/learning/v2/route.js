import {
  admin,
  services,
  DB,
  C,
  BUCKET,
  Query,
  ID,
  list,
  lessons,
  course,
  get,
  json,
  errorResponse,
  fail,
  cleanText,
  youtubeSource,
} from "@/lib/learning-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ==========================================
// GET COURSES AND LESSONS
// ==========================================

export async function GET(request) {
  try {
    await admin(request);

    const { db } = services();

    const id = new URL(
      request.url
    ).searchParams.get("courseId");

    if (id) {
      return json({
        lessons: await lessons(db, id),
      });
    }

    return json({
      courses: await list(
        db,
        C.courses,
        [Query.orderDesc("$createdAt")]
      ),

      bucketId: BUCKET,
    });
  } catch (e) {
    return errorResponse(e);
  }
}

// ==========================================
// CREATE AND UPDATE COURSES
// ==========================================

export async function POST(request) {
  try {
    const user = await admin(request);

    const { db, storage } = services();

    const b = await request.json();

    // ======================================
    // SAVE COURSE
    // ======================================

    if (b.action === "saveCourse") {
      const price = Number(b.price);

      const pricePaise = Math.round(
        price * 100
      );

      if (
        b.price === "" ||
        !Number.isFinite(price) ||
        price < 0 ||
        price > 1000000 ||
        Math.abs(
          price * 100 - pricePaise
        ) > 0.00001
      ) {
        fail(
          "Enter a valid price in rupees."
        );
      }

      const status =
        b.status === "published"
          ? "published"
          : "draft";

      const thumbnail = cleanText(
        b.thumbnail,
        2000,
        false
      );

      if (
        thumbnail &&
        !/^https:\/\/[^\s]+$/.test(thumbnail)
      ) {
        fail(
          "Use an HTTPS thumbnail URL."
        );
      }

      const admissionRefs = [
        ...new Set(
          String(b.admissionRefs || "")
            .split(",")
            .map((x) => x.trim())
            .filter(Boolean)
        ),
      ];

      if (
        admissionRefs.length > 50 ||
        admissionRefs.some(
          (x) => x.length > 255
        )
      ) {
        fail(
          "Maximum 50 admission references, 255 characters each."
        );
      }

      const data = {
        title: cleanText(b.title, 255),

        description: cleanText(
          b.description,
          10000
        ),

        category: cleanText(
          b.category,
          100
        ),

        instructor: cleanText(
          b.instructor,
          255
        ),

        thumbnail,
        pricePaise,
        status,
        admissionRefs,
      };

      // Update an existing course

      if (b.id) {
        const old = await course(
          db,
          b.id,
          false
        );

        const rows = await lessons(
          db,
          old.$id
        );

        if (
          status === "published" &&
          !rows.length
        ) {
          fail(
            "Add at least one lesson before publishing."
          );
        }

        if (
          status === "published" &&
          pricePaise > 0 &&
          !rows.slice(1).some(
            (l) => l.source === "upload"
          )
        ) {
          fail(
            "Paid courses require at least one private uploaded lesson after the introduction."
          );
        }

        const updated =
          await db.updateDocument(
            DB,
            C.courses,
            b.id,
            data
          );

        return json({
          course: updated,
        });
      }

      // Create a new course

      if (status === "published") {
        fail(
          "Create a draft, add lessons, then publish."
        );
      }

      console.log(
  "=========================================="
);

console.log("CREATING NEW LEARNING COURSE");

console.log("Database ID:", DB);

console.log("Collection ID:", C.courses);

console.log(
  "Course Data:",
  JSON.stringify(data, null, 2)
);

console.log(
  "=========================================="
);


      const created =
        await db.createDocument(
          DB,
          C.courses,
          ID.unique(),
          data,
          []
        );

      return json(
        {
          course: created,
        },
        201
      );
    }

    // ======================================
    // ADD VIDEO OR PLAYLIST
    // ======================================

    if (b.action === "addLesson") {
      const c = await course(
        db,
        b.courseId,
        false
      );

      const rows = await lessons(
        db,
        c.$id
      );

      let source;
      let sourceId;

      if (b.source === "upload") {
        source = "upload";

        sourceId = cleanText(
          b.fileId,
          36
        );

        const f = await storage.getFile(
          BUCKET,
          sourceId
        );

        const allowedTypes = [
          "video/mp4",
          "video/webm",
        ];

        if (
          !allowedTypes.includes(
            f.mimeType
          ) ||
          f.chunksUploaded !== f.chunksTotal
        ) {
          fail(
            "Upload a complete MP4 or WebM video."
          );
        }

        const expected =
          `read("user:${user.$id}")`;

        const unsafePermissions =
          (f.$permissions || []).some(
            (p) =>
              p.startsWith("read(") &&
              p !== expected
          );

        if (unsafePermissions) {
          fail(
            "Video has unsafe read permissions."
          );
        }
      } else {
        const result = youtubeSource(
          b.youtubeUrl
        );

        source = result.source;
        sourceId = result.sourceId;
      }

      const duplicate = rows.some(
        (l) =>
          l.source === source &&
          l.sourceId === sourceId
      );

      if (duplicate) {
        fail(
          "This video or playlist is already in the course.",
          409
        );
      }

      const position =
        (rows.at(-1)?.position || 0) + 1;

      const lesson =
        await db.createDocument(
          DB,
          C.lessons,
          ID.unique(),
          {
            courseId: c.$id,
            title: cleanText(b.title, 255),
            source,
            sourceId,
            position,
          },
          []
        );

      return json(
        { lesson },
        201
      );
    }

    // ======================================
    // RENAME LESSON
    // ======================================

    if (b.action === "renameLesson") {
      const l = await get(
        db,
        C.lessons,
        b.id
      );

      if (!l) {
        fail("Lesson not found.", 404);
      }

      const updated =
        await db.updateDocument(
          DB,
          C.lessons,
          l.$id,
          {
            title: cleanText(
              b.title,
              255
            ),
          }
        );

      return json({
        lesson: updated,
      });
    }

    // ======================================
    // DELETE LESSON
    // ======================================

    if (b.action === "deleteLesson") {
      const l = await get(
        db,
        C.lessons,
        b.id
      );

      if (!l) {
        fail("Lesson not found.", 404);
      }

      const c = await course(
        db,
        l.courseId,
        false
      );

      if (c.status === "published") {
        fail(
          "Unpublish before removing a lesson."
        );
      }

      await db.deleteDocument(
        DB,
        C.lessons,
        l.$id
      );

      return json({
        ok: true,
      });
    }

    fail("Unknown action.");
  } catch (e) {
    return errorResponse(e);
  }
}