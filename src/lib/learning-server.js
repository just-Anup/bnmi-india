import "server-only";

import {
  readStudentSession,
  credentialTag,
  safeEqual,
} from "@/lib/student-session";

import {
  Client,
  Account,
  Databases,
  Storage,
  Tokens,
  Query,
  ID,
} from "node-appwrite";

import {
  createHash,
  createHmac,
  timingSafeEqual,
} from "node:crypto";

import Razorpay from "razorpay";

// ==========================================
// CONFIGURATION
// ==========================================

export const DB =
  process.env.NEXT_PUBLIC_APPWRITE_DATABASE_ID;

export const BUCKET =
  process.env.NEXT_PUBLIC_LEARNING_VIDEO_BUCKET_ID ||
  "6b1650c1000935581ec5";

export const C = {
  courses: "6b16453a0016ba9a615d",
  lessons: "6b164dec001282f0d9cf",
  purchases: "6b164e97003991d595e1",
  students: "6b164f0000303947399d",
  progress: "6b164f7a001cbafb50ce",
};

const endpoint =
  process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT;

const project =
  process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID;

// ==========================================
// ERROR HANDLING
// ==========================================

export class LearningError extends Error {
  constructor(message, status = 400) {
    super(message);

    this.status = status;
  }
}

export const fail = (message, status) => {
  throw new LearningError(message, status);
};

export const json = (data, status = 200) => {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store, private",
    },
  });
};

export function errorResponse(error) {
  // ==========================================
  // DISPLAY BACKEND ERROR IN TERMINAL
  // ==========================================

  console.error(
    "=========================================="
  );

  console.error("BNMI LEARNING API ERROR");

  console.error("Error Code:", error?.code);

  console.error("Error Type:", error?.type);

  console.error("Error Message:", error?.message);

  console.error(
    "=========================================="
  );

  // ==========================================
  // CUSTOM LEARNING ERRORS
  // ==========================================

  if (error instanceof LearningError) {
    return json(
      {
        error: error.message,
      },
      error.status
    );
  }

  // ==========================================
  // DUPLICATE DOCUMENT ERROR
  // ==========================================

  if (error?.code === 409) {
    return json(
      {
        error:
          "A record already exists. Refresh and try again.",
      },
      409
    );
  }

  // ==========================================
  // INVALID APPWRITE DOCUMENT STRUCTURE
  // ==========================================

  if (
    error?.type === "document_invalid_structure"
  ) {
    return json(
      {
        error:
          "Course attributes do not match the Appwrite collection. Check the server terminal for details.",
      },
      400
    );
  }

  // ==========================================
  // GENERAL SERVER ERROR
  // ==========================================

  return json(
    {
      error:
        "Learning service unavailable. Check server configuration and logs.",
    },
    500
  );
}
// ==========================================
// APPWRITE CONNECTION
// ==========================================

function client() {
  if (
    !endpoint ||
    !project ||
    !DB ||
    !process.env.APPWRITE_API_KEY
  ) {
    fail(
      "Learning server is not configured.",
      503
    );
  }

  return new Client()
    .setEndpoint(endpoint)
    .setProject(project);
}

export function services() {
  const c = client().setKey(
    process.env.APPWRITE_API_KEY
  );

  return {
    db: new Databases(c),
    storage: new Storage(c),
    tokens: new Tokens(c),
  };
}

// ==========================================
// AUTHENTICATION
// ==========================================

export async function auth(
  request,
  required = true
) {
  const jwt = request.headers.get(
    "x-appwrite-jwt"
  );

  if (!jwt) {
    if (required) {
      fail(
        "Sign in to BNMI Learning first.",
        401
      );
    }

    return null;
  }

  try {
    return await new Account(
      client().setJWT(jwt)
    ).get();
  } catch {
    if (required) {
      fail(
        "Session expired. Sign in again.",
        401
      );
    }

    return null;
  }
}

export async function admin(request) {
  const user = await auth(request);

  const adminEmail =
    process.env.APPWRITE_ADMIN_EMAIL;

  if (
    !user.emailVerification ||
    !adminEmail ||
    user.email.toLowerCase() !==
      adminEmail.trim().toLowerCase()
  ) {
    fail("Admin access required.", 403);
  }

  return user;
}

// ==========================================
// DATABASE HELPERS
// ==========================================

export async function get(
  db,
  collection,
  id
) {
  if (
    typeof id !== "string" ||
    !id ||
    id.length > 36
  ) {
    fail("Invalid record ID.");
  }

  try {
    return await db.getDocument(
      DB,
      collection,
      id
    );
  } catch (e) {
    if (e.code === 404) {
      return null;
    }

    throw e;
  }
}

export async function list(
  db,
  col,
  queries = []
) {
  const out = [];

  let cursor;

  do {
    const r = await db.listDocuments(
      DB,
      col,
      [
        ...queries,

        Query.limit(100),

        ...(cursor
          ? [Query.cursorAfter(cursor)]
          : []),
      ]
    );

    out.push(...r.documents);

    if (r.documents.length < 100) {
      break;
    }

    cursor = r.documents.at(-1).$id;
  } while (true);

  return out;
}

// ==========================================
// STUDENT ACCOUNT
// ==========================================

// ==========================================
// STUDENT AUTHENTICATION
// ==========================================

export async function student(
  request,
  db,
  required = true
) {
  const session = readStudentSession(request);

  // ========================================
  // CHECK STUDENT SESSION
  // ========================================

  if (!session) {
    if (required) {
      fail(
        "Please sign in to your student account again.",
        401
      );
    }

    return null;
  }

  // ========================================
  // FETCH EXISTING ADMISSION
  // ========================================

  const profile = await get(
    db,
    "student_admissions",
    session.studentId
  );

  if (!profile) {
    if (required) {
      fail(
        "Student admission not found.",
        403
      );
    }

    return null;
  }

  // ========================================
  // CHECK FOR CHANGED CREDENTIALS
  // ========================================

  const currentTag = credentialTag(profile);

  if (
    !safeEqual(
      session.credentialTag,
      currentTag
    )
  ) {
    if (required) {
      fail(
        "Your credentials have changed. Please sign in again.",
        401
      );
    }

    return null;
  }

  // ========================================
  // RETURN AUTHENTICATED STUDENT
  // ========================================

  return {
    profile,
  };
}
export function safeProfile(p) {
  const fields = [
    "$id",
    "studentName",
    "address",
    "batch",
    "courseCode",
    "courseName",
    "courseType",
    "createdById",
    "dob",
    "examMode",
    "examSubmitted",
    "fatherName",
    "franchiseId",
    "franchiseEmail",
    "instituteName",
    "mobile",
    "motherName",
    "onlineExamStarted",
    "photoId",
    "rollNumber",
    "semester",
    "subjects",
  ];

  return Object.fromEntries(
    fields
      .filter((k) => p[k] !== undefined)
      .map((k) => [k, p[k]])
  );
}

// ==========================================
// PURCHASE & PROGRESS IDS
// ==========================================

export const courseIdKey = (
  studentId,
  courseId
) => {
  return createHash("sha256")
    .update(`${studentId}:${courseId}`)
    .digest("hex")
    .slice(0, 36);
};

export const progressKey = (
  studentId,
  lessonId
) => {
  return courseIdKey(
    studentId,
    lessonId
  );
};

export async function purchase(
  db,
  s,
  c
) {
  if (!s) {
    return null;
  }

  return get(
    db,
    C.purchases,
    courseIdKey(
      s.profile.$id,
      c.$id
    )
  );
}

// ==========================================
// COURSE MATCHING
// ==========================================

export function admitted(s, c) {
  if (!s) {
    return false;
  }

  const norm = (x) => {
    return String(x || "")
      .trim()
      .toLowerCase();
  };

  const refs = [
    s.profile.courseName,
    s.profile.courseCode,
  ]
    .map(norm)
    .filter(Boolean);

  return (c.admissionRefs || []).some(
    (x) => refs.includes(norm(x))
  );
}

export async function course(
  db,
  id,
  published = true
) {
  const c = await get(
    db,
    C.courses,
    id
  );

  if (
    !c ||
    (published &&
      c.status !== "published")
  ) {
    fail("Course not found.", 404);
  }

  return c;
}

export async function lessons(db, id) {
  return list(
    db,
    C.lessons,
    [
      Query.equal("courseId", id),
      Query.orderAsc("position"),
    ]
  );
}

// ==========================================
// FREE & PREMIUM LESSONS
// ==========================================

export const freeLesson = (
  lesson,
  all
) => {
  return (
    lesson.source !== "upload" ||
    all[0]?.$id === lesson.$id
  );
};

export function courseView(c) {
  return {
    id: c.$id,
    title: c.title,
    description: c.description,
    category: c.category,
    instructor: c.instructor,
    thumbnail: c.thumbnail,
    pricePaise: c.pricePaise,
    status: c.status,
  };
}

export function lessonView(
  l,
  all,
  unlocked,
  done
) {
  return {
    id: l.$id,
    title: l.title,
    source: l.source,
    position: l.position,

    free: freeLesson(l, all),

    locked:
      !unlocked &&
      !freeLesson(l, all),

    completed: done.has(l.$id),
  };
}

// ==========================================
// TEXT VALIDATION
// ==========================================

export function cleanText(
  value,
  max,
  required = true
) {
  const s = String(value ?? "").trim();

  if (
    (required && !s) ||
    s.length > max
  ) {
    fail(
      `Enter valid text (maximum ${max} characters).`
    );
  }

  return s;
}

// ==========================================
// YOUTUBE VIDEO & PLAYLIST
// ==========================================

export function youtubeSource(value) {
  let u;

  try {
    u = new URL(value);
  } catch {
    fail("Enter a valid YouTube URL.");
  }

  const allowedHosts = [
    "youtube.com",
    "www.youtube.com",
    "m.youtube.com",
    "youtu.be",
    "www.youtube-nocookie.com",
  ];

  if (
    u.protocol !== "https:" ||
    !allowedHosts.includes(u.hostname)
  ) {
    fail("Use an HTTPS YouTube link.");
  }

  const playlist =
    u.searchParams.get("list");

  if (
    playlist &&
    /^[\w-]{10,150}$/.test(playlist)
  ) {
    return {
      source: "playlist",
      sourceId: playlist,
    };
  }

  const id =
    u.hostname === "youtu.be"
      ? u.pathname.split("/")[1]
      : u.searchParams.get("v") ||
        u.pathname.match(
          /^\/(?:embed|shorts|live)\/([\w-]+)/
        )?.[1];

  if (
    !/^[\w-]{11}$/.test(id || "")
  ) {
    fail(
      "Invalid YouTube video or playlist ID."
    );
  }

  return {
    source: "youtube",
    sourceId: id,
  };
}

// ==========================================
// RAZORPAY CONFIGURATION
// ==========================================

export function razor() {
  if (
    !process.env.RAZORPAY_KEY_ID ||
    !process.env.RAZORPAY_KEY_SECRET
  ) {
    fail(
      "Payment service is not configured.",
      503
    );
  }

  return new Razorpay({
    key_id:
      process.env.RAZORPAY_KEY_ID,

    key_secret:
      process.env.RAZORPAY_KEY_SECRET,
  });
}

export function validSignature(
  data,
  signature,
  secret
) {
  if (
    !secret ||
    typeof signature !== "string" ||
    !/^[a-f0-9]{64}$/i.test(signature)
  ) {
    return false;
  }

  return timingSafeEqual(
    Buffer.from(signature, "hex"),

    createHmac("sha256", secret)
      .update(data)
      .digest()
  );
}

// ==========================================
// VERIFY COURSE PAYMENT
// ==========================================

export async function settle(
  db,
  record,
  paymentId
) {
  const r = razor();

  const [p, o] = await Promise.all([
    r.payments.fetch(paymentId),
    r.orders.fetch(record.orderId),
  ]);

  if (
    p.order_id !== record.orderId ||
    p.amount !== record.amountPaise ||
    p.currency !== "INR" ||
    p.status !== "captured" ||
    o.amount !== record.amountPaise ||
    o.currency !== "INR" ||
    o.status !== "paid" ||
    o.notes?.purchaseId !== record.$id ||
    o.notes?.purpose !== "bnmi_learning"
  ) {
    fail(
      "Payment is not captured or does not match this course order.",
      409
    );
  }

  if (record.status === "paid") {
    return record;
  }

  return db.updateDocument(
    DB,
    C.purchases,
    record.$id,
    {
      status: "paid",
      paymentId: p.id,
    }
  );
}

// ==========================================
// CREATE COURSE PAYMENT ORDER
// ==========================================

export async function startOrder(
  db,
  s,
  c
) {
  const id = courseIdKey(
    s.profile.$id,
    c.$id
  );

  let p = await get(
    db,
    C.purchases,
    id
  );

  if (p) {
    return p;
  }

  if (c.pricePaise <= 0) {
    fail(
      "This course has no paid lessons."
    );
  }

  const r = razor();

  const order = await r.orders.create({
    amount: c.pricePaise,
    currency: "INR",
    receipt: id,

    notes: {
      purpose: "bnmi_learning",
      purchaseId: id,
    },
  });

  try {
    return await db.createDocument(
      DB,
      C.purchases,
      id,
      {
        studentId: s.profile.$id,
        courseId: c.$id,
        orderId: order.id,
        amountPaise: c.pricePaise,
        status: "pending",
        paymentId: "",
      },
      []
    );
  } catch (e) {
    if (e.code === 409) {
      p = await get(
        db,
        C.purchases,
        id
      );

      if (p) {
        return p;
      }
    }

    throw e;
  }
}

export { Query, ID };