import { learningUser } from "@/lib/learner";
import {
  services,
  student,
  safeProfile,
  DB,
  C,
  BUCKET,
  Query,
  list,
  course,
  lessons,
  purchase,
  admitted,
  courseView,
  lessonView,
  freeLesson,
  json,
  errorResponse,
  fail,
  startOrder,
  settle,
  validSignature,
  progressKey,
  razor,
} from "@/lib/learning-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ==========================================
// GET COURSE DETAILS
// ==========================================

export async function GET(request) {
  try {
    const { db } = services();

    const url = new URL(request.url);

    const action =
      url.searchParams.get("action") ||
      "catalog";

    const s = action === "profile"
      ? await student(request, db, true)
      : await learningUser(request, db, false);

    // Student profile

    if (action === "profile") {
      return json({
        student: safeProfile(s.profile),
      });
    }

    // All published courses

    if (action === "catalog") {
      const all = await list(
        db,
        C.courses,
        [
          Query.equal(
            "status",
            "published"
          ),

          Query.orderDesc("$createdAt"),
        ]
      );

      const bought = s
        ? await list(
            db,
            C.purchases,
            [
              Query.equal(
                "studentId",
                s.profile.$id
              ),
            ]
          )
        : [];

      const owned = new Set(
        bought
          .filter(
            (p) => p.status === "paid"
          )
          .map((p) => p.courseId)
      );

      const counts = new Map();
      if (s?.kind === "learner") {
        const progress = await list(db, C.progress, [
          Query.equal("studentId", s.profile.$id),
        ]);
        for (const row of progress) {
          counts.set(row.courseId, (counts.get(row.courseId) || 0) + 1);
        }
      }
      return json({
        signedIn: !!s,

        courses: all.map((c) => ({
          ...courseView(c),

          owned: owned.has(c.$id),
          ...(s?.kind === "learner" ? { completedCount: counts.get(c.$id) || 0 } : {}),

          admitted: admitted(s, c),
        })),
      });
    }

    // Individual course details

    if (action === "detail") {
      const c = await course(
        db,
        url.searchParams.get("id")
      );

      const rows = await lessons(
        db,
        c.$id
      );

      const p = await purchase(
        db,
        s,
        c
      );

      const owned = p?.status === "paid";

      const done = new Set(
        s
          ? (
              await list(
                db,
                C.progress,
                [
                  Query.equal(
                    "studentId",
                    s.profile.$id
                  ),

                  Query.equal(
                    "courseId",
                    c.$id
                  ),
                ]
              )
            ).map((x) => x.lessonId)
          : []
      );

      return json({
        signedIn: !!s,

        course: {
          ...courseView(c),

          owned,

          admitted: admitted(s, c),

          pending: p?.status === "pending",

          pendingAmount:
            p?.status === "pending"
              ? p.amountPaise
              : null,
        },

        lessons: rows.map((l) =>
          lessonView(
            l,
            rows,
            owned || c.pricePaise === 0,
            done
          )
        ),
      });
    }

    fail("Unknown action.");
  } catch (e) {
    return errorResponse(e);
  }
}

// ==========================================
// VIDEO ACCESS AND PAYMENTS
// ==========================================

export async function POST(request) {
  try {
    const { db, tokens } = services();

    const b = await request.json();

    const c = await course(
      db,
      b.courseId
    );

    const s = await learningUser(
      request,
      db,
      b.action !== "play"
    );

    const p = await purchase(
      db,
      s,
      c
    );

    const owned = p?.status === "paid";

    // ======================================
    // PLAY VIDEO OR COMPLETE LESSON
    // ======================================

    if (
      b.action === "play" ||
      b.action === "complete"
    ) {
      const rows = await lessons(
        db,
        c.$id
      );

      const l = rows.find(
        (x) => x.$id === b.lessonId
      );

      if (!l) {
        fail("Lesson not found.", 404);
      }

      if (
        !freeLesson(l, rows) &&
        !owned &&
        c.pricePaise > 0
      ) {
        fail(
          "Purchase this course to unlock the lesson.",
          403
        );
      }

      // Save completed lesson

      if (b.action === "complete") {
        const id = progressKey(
          s.profile.$id,
          l.$id
        );

        try {
          await db.createDocument(
            DB,
            C.progress,
            id,
            {
              studentId: s.profile.$id,
              courseId: c.$id,
              lessonId: l.$id,
            },
            []
          );
        } catch (e) {
          if (e.code !== 409) {
            throw e;
          }
        }

        return json({
          ok: true,
        });
      }

      // Private uploaded video

      if (l.source === "upload") {
        const expire = new Date(
          Date.now() +
          2 * 60 * 60 * 1000
        ).toISOString();

        const token =
          await tokens.createFileToken(
            BUCKET,
            l.sourceId,
            expire
          );

        if (!token.secret) {
          fail(
            "File token unavailable.",
            503
          );
        }

        const endpoint =
          process.env
            .NEXT_PUBLIC_APPWRITE_ENDPOINT
            .replace(/\/$/, "");

        const url = new URL(
          `${endpoint}/storage/buckets/` +
          `${encodeURIComponent(BUCKET)}/files/` +
          `${encodeURIComponent(l.sourceId)}/view`
        );

        url.searchParams.set(
          "project",
          process.env
            .NEXT_PUBLIC_APPWRITE_PROJECT_ID
        );

        url.searchParams.set(
          "token",
          token.secret
        );

        return json({
          source: l.source,
          url: url.toString(),
          expire,
        });
      }

      // YouTube video or playlist

      const url =
        l.source === "playlist"
          ? `https://www.youtube-nocookie.com/embed/videoseries?list=${encodeURIComponent(l.sourceId)}`
          : `https://www.youtube-nocookie.com/embed/${encodeURIComponent(l.sourceId)}`;

      return json({
        source: l.source,
        url,
      });
    }

    // ======================================
    // CREATE RAZORPAY ORDER
    // ======================================

    if (b.action === "order") {
      if (owned) {
        return json({
          owned: true,
        });
      }

      const rows = await lessons(
        db,
        c.$id
      );

      const hasPremium = rows
        .slice(1)
        .some(
          (l) => l.source === "upload"
        );

      if (!hasPremium) {
        fail(
          "No premium lessons available."
        );
      }

      const order = await startOrder(
        db,
        s,
        c
      );

      if (order.status === "paid") {
        return json({
          owned: true,
        });
      }

      const existing =
        await razor().orders.fetch(
          order.orderId
        );

      if (existing.status === "paid") {
        const payments =
          await razor().orders.fetchPayments(
            order.orderId
          );

        const captured =
          payments.items.find(
            (x) => x.status === "captured"
          );

        if (!captured) {
          fail(
            "Order paid but capture is not confirmed yet. Use Restore payment.",
            409
          );
        }

        await settle(
          db,
          order,
          captured.id
        );

        return json({
          owned: true,
        });
      }

      return json({
        orderId: order.orderId,
        amount: order.amountPaise,

        key: process.env.RAZORPAY_KEY_ID,
      });
    }

    // ======================================
    // VERIFY PAYMENT
    // ======================================

    if (b.action === "verify") {
      if (
        !p ||
        p.orderId !== b.orderId ||
        !validSignature(
          `${p.orderId}|${b.paymentId}`,
          b.signature,
          process.env.RAZORPAY_KEY_SECRET
        )
      ) {
        fail(
          "Invalid payment verification.",
          400
        );
      }

      await settle(
        db,
        p,
        b.paymentId
      );

      return json({
        owned: true,
      });
    }

    // ======================================
    // RESTORE SUCCESSFUL PAYMENT
    // ======================================

    if (b.action === "recover") {
      if (owned) {
        return json({
          owned: true,
        });
      }

      if (!p) {
        fail("No purchase found.", 404);
      }

      const payments =
        await razor().orders.fetchPayments(
          p.orderId
        );

      const captured =
        payments.items.find(
          (x) => x.status === "captured"
        );

      if (!captured) {
        fail(
          "No captured payment yet. If debited, do not pay again; contact BNMI.",
          409
        );
      }

      await settle(
        db,
        p,
        captured.id
      );

      return json({
        owned: true,
      });
    }

    fail("Unknown action.");
  } catch (e) {
    return errorResponse(e);
  }
}