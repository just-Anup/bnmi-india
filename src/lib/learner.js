import "server-only";
import { createHash, randomBytes, scrypt } from "node:crypto";
import { promisify } from "node:util";
import { DB, Query, get, fail, student } from "@/lib/learning-server";
import { safeEqual } from "@/lib/student-session";

export const USERS = "online_learners";
const LIMITS = "online_auth_limits";
const derive = promisify(scrypt);
const sha = (value) => createHash("sha256").update(value).digest("hex");
const now = () => Math.floor(Date.now() / 1000);

export async function passwordHash(password, salt = randomBytes(16).toString("hex")) {
  const key = await derive(password, salt, 64, {
    N: 32768,
    r: 8,
    p: 3,
    maxmem: 64 * 1024 * 1024,
  });
  return salt + "." + key.toString("hex");
}

export async function verifyPassword(row, password) {
  const stored = row?.passHash || "";
  const actual = await passwordHash(password, stored.split(".")[0] || undefined);
  if (!row || !safeEqual(actual, stored)) fail("Incorrect username, email or password.", 401);
}

export function profile(row) {
  const { $id, name, email, username, dob } = row;
  return { $id, name, email, username, dob };
}

export async function issue(db, row, changes = {}) {
  const token = "ol_" + row.$id + "_" + randomBytes(32).toString("hex");
  const updated = await db.updateDocument(DB, USERS, row.$id, {
    ...changes,
    sessionHash: sha(token),
    expiresAt: now() + 30 * 86400,
  });
  return { token, learner: profile(updated) };
}

export function isLearner(request) {
  return /^Bearer ol_/i.test(request.headers.get("authorization") || "");
}

export async function learnerSession(request, db) {
  const match = /^Bearer (ol_([a-f0-9]{20})_[a-f0-9]{64})$/.exec(
    request.headers.get("authorization") || "",
  );
  const row = match && (await get(db, USERS, match[2]));
  if (!row || !(row.expiresAt > now()) || !safeEqual(sha(match[1]), row.sessionHash)) {
    fail("Learner session expired. Sign in again.", 401);
  }
  return row;
}

// A colon cannot occur in an Appwrite admission document ID.
// No email, enrolment or course reference participates in ownership.
export async function learningUser(request, db, required = true) {
  if (!isLearner(request)) return student(request, db, required);
  const row = await learnerSession(request, db);
  return { kind: "learner", profile: { $id: "ol:" + row.$id }, expiresAt: row.expiresAt };
}

// Shared counters across Vercel instances. No raw addresses or logins stored.
export async function throttle(request, db, action, identifier) {
  const ip =
    request.headers.get("x-vercel-forwarded-for") ||
    request.headers.get("x-forwarded-for")?.split(",")[0] ||
    "local";
  const window = Math.floor(now() / 600);
  async function count(key, max) {
    const id = sha([window, action, key].join("|")).slice(0, 36);
    try {
      await db.createDocument(DB, LIMITS, id, { hits: 1 }, []);
    } catch (e) {
      if (e.code !== 409) throw e;
      const r = await db.incrementDocumentAttribute(DB, LIMITS, id, "hits", 1);
      if (r.hits > max) fail("Too many attempts. Try again in 10 minutes.", 429);
    }
  }
  await count("ip:" + ip, action === "register" ? 10 : 60);
  await count("id:" + identifier, 12);
  if (Math.random() < 0.1) {
    const stale = await db
      .listDocuments(DB, LIMITS, [
        Query.lessThan("$createdAt", new Date(Date.now() - 3600000).toISOString()),
        Query.limit(30),
      ])
      .catch(() => null);
    await Promise.allSettled(
      (stale?.documents || []).map((r) => db.deleteDocument(DB, LIMITS, r.$id)),
    );
  }
}