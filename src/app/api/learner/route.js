import { randomBytes } from "node:crypto";
import { DB, Query, services, fail, json, LearningError } from "@/lib/learning-server";
import {
  USERS,
  issue,
  profile,
  passwordHash,
  verifyPassword,
  throttle,
  learnerSession,
} from "@/lib/learner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function details(b) {
  const name = typeof b.name === "string" ? b.name.trim() : "";
  if (!name || name.length > 100 || /[\x00-\x1f]/.test(name)) fail("Enter your full name.");
  const dob = b.dob;
  if (
    typeof dob !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(dob) ||
    !Number.isFinite(Date.parse(dob)) ||
    new Date(dob).toISOString().slice(0, 10) !== dob ||
    dob < "1900-01-01" ||
    dob > new Date(Date.now() + 19800000).toISOString().slice(0, 10)
  ) {
    fail("Enter a valid date of birth as YYYY-MM-DD.");
  }
  return { name, dob };
}

function checkPassword(password) {
  if (typeof password !== "string" || password.trim().length < 15 || password.length > 128)
    fail("Use a password with 15 to 128 characters.");
}

export async function POST(request) {
  try {
    if (
      !request.headers.get("content-type")?.includes("application/json") ||
      Number(request.headers.get("content-length")) > 8192
    )
      fail("Invalid request.", 400);
    const b = await request.json().catch(() => null);
    if (!b || typeof b.action !== "string") fail("Invalid request.");
    const { db } = services();
    const canonical = (value) => (typeof value === "string" ? value.trim().toLowerCase() : "");
    const { action, password } = b;

    if (action === "register") {
      const username = canonical(b.username);
      const email = canonical(b.email);
      if (!/^[a-z0-9][a-z0-9_.-]{2,31}$/.test(username))
        fail(
          "Use 3–32 letters, numbers, dots, hyphens or underscores. Start with a letter or number.",
        );
      if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
        fail("Enter a valid email.");
      const data = details(b);
      checkPassword(password);
      await throttle(request, db, action, email);
      await db.createDocument(
        DB,
        USERS,
        randomBytes(10).toString("hex"),
        {
          ...data,
          username,
          email,
          passHash: await passwordHash(password),
          sessionHash: "-",
          expiresAt: 0,
        },
        [],
      );
      return json({ ok: true }, 201);
    }

    if (action === "login") {
      const id = canonical(b.identifier);
      if (
        !id ||
        id.length > 254 ||
        typeof password !== "string" ||
        !password ||
        password.length > 128
      )
        fail("Enter your username or email and password.");
      await throttle(request, db, action, id);
      const { documents } = await db.listDocuments(DB, USERS, [
        Query.equal(id.includes("@") ? "email" : "username", id),
        Query.limit(1),
      ]);
      const row = documents[0];
      await verifyPassword(row, password);
      return json(await issue(db, row));
    }

    const row = await learnerSession(request, db);
    if (action === "me") return json({ learner: profile(row) });
    if (action === "logout") {
      await db.updateDocument(DB, USERS, row.$id, { sessionHash: "-", expiresAt: 0 });
      return json({ ok: true });
    }
    if (action === "update") {
      const changes = details(b);
      if (b.newPassword) {
        checkPassword(b.newPassword);
        if (typeof password !== "string" || !password || password.length > 128)
          fail("Enter your current password.");
        await throttle(request, db, action, row.$id);
        await verifyPassword(row, password);
        changes.passHash = await passwordHash(b.newPassword);
        return json(await issue(db, row, changes));
      }
      const updated = await db.updateDocument(DB, USERS, row.$id, changes);
      return json({ learner: profile(updated) });
    }
    fail("Unknown learner action.");
  } catch (e) {
    if (e instanceof LearningError) return json({ error: e.message }, e.status);
    if (e.code === 409) return json({ error: "Username or email already registered." }, 409);
    console.error("BNMI learner request failed", e.code, e.type);
    return json({ error: "Learner service unavailable. Check server configuration." }, 503);
  }
}