// Run from the website root with Node 22.15+ or 24. No network or live credentials.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { readFileSync } from "node:fs";
import { createHmac } from "node:crypto";
import { Databases, Tokens } from "node-appwrite";

Object.assign(process.env, {
  NEXT_PUBLIC_APPWRITE_ENDPOINT: "https://example.test/v1",
  NEXT_PUBLIC_APPWRITE_PROJECT_ID: "test",
  NEXT_PUBLIC_APPWRITE_DATABASE_ID: "test",
  APPWRITE_API_KEY: "mock",
  RAZORPAY_KEY_ID: "test",
  RAZORPAY_KEY_SECRET: "fake",
  STUDENT_SESSION_SECRET: "ab".repeat(32),
});
globalThis.fetch = () => {
  throw new Error("External fetch disabled in tests");
};
const src = new URL("../src/", import.meta.url);
const js = (path) => new URL(path + ".js", src).href;
registerHooks({
  resolve(spec, ctx, next) {
    if (spec === "server-only")
      return { shortCircuit: true, url: "data:text/javascript,export default null" };
    if (spec === "next/server") return next("next/server.js", ctx);
    if (spec === "razorpay")
      return {
        shortCircuit: true,
        url: "data:text/javascript,export default globalThis.TestRazorpay",
      };
    if (spec.startsWith("@/")) return { shortCircuit: true, url: js(spec.slice(2)) };
    if (spec.startsWith(".") && ctx.parentURL?.startsWith(src.href))
      return { shortCircuit: true, url: new URL(spec + ".js", ctx.parentURL).href };
    return next(spec, ctx);
  },
  load(url, ctx, next) {
    if (url.startsWith(src.href))
      return { shortCircuit: true, format: "module", source: readFileSync(new URL(url), "utf8") };
    return next(url, ctx);
  },
});
let order;
let paid = false;
globalThis.TestRazorpay = class {
  orders = {
    create: async (o) => (order = { ...o, id: "order_test" }),
    fetch: async () => ({ ...order, status: paid ? "paid" : "created" }),
    fetchPayments: async () => ({ items: [await this.payments.fetch("p1")] }),
  };
  payments = {
    fetch: async (id) => ({
      id,
      order_id: order.id,
      status: paid ? "captured" : "authorized",
      amount: order.amount,
      currency: "INR",
    }),
  };
};
const store = new Map();
const docs = (col) => {
  if (!store.has(col)) store.set(col, new Map());
  return store.get(col);
};
function fail(code) {
  throw Object.assign(new Error("mock Appwrite"), { code });
}
const proto = Databases.prototype;
proto.getDocument = async (_, col, id) => docs(col).get(id) || fail(404);
proto.createDocument = async (_, col, id, data, permissions) => {
  assert.deepEqual(permissions, []);
  if (docs(col).has(id)) fail(409);
  if (
    col === "online_learners" &&
    [...docs(col).values()].some((d) => d.email === data.email || d.username === data.username)
  )
    fail(409);
  const row = { ...data, $id: id };
  docs(col).set(id, row);
  return row;
};
proto.updateDocument = async (_, col, id, data) => {
  const row = { ...(docs(col).get(id) || fail(404)), ...data };
  docs(col).set(id, row);
  return row;
};
proto.incrementDocumentAttribute = async (_, col, id, key, n) => {
  const row = docs(col).get(id);
  row[key] += n;
  return row;
};
proto.listDocuments = async (_, col, queries = []) => {
  let rows = [...docs(col).values()];
  for (const q of queries.map((q) => JSON.parse(q))) {
    if (q.method === "equal") rows = rows.filter((d) => q.values.includes(d[q.attribute]));
    if (q.method === "lessThan") rows = [];
  }
  return { documents: rows };
};
Tokens.prototype.createFileToken = async () => ({ secret: "private-test-token" });
const api = (path) => import(js("app/api/" + path + "/route"));
const account = await api("learner");
const classroom = await api("learning/v2");
const checkout = await api("student/mobile-checkout");
const portal = await api("student/mobile-session");
const { C } = await import(js("lib/learning-server"));
const { NextRequest } = await import("next/server.js");
const data = {
  name: "Test Learner",
  username: "Test_Name",
  email: "TEST@EXAMPLE.TEST",
  dob: "2000-02-29",
  password: "My long new passphrase",
};
let passed = 0;
async function call(handler, body, token, expected = 200, search = "") {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = "Bearer " + token;
  const request = new NextRequest("https://example.test/api/test" + search, {
    method: body ? "POST" : "GET",
    headers,
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const response = await handler(request);
  const out = await response.json();
  assert.equal(
    response.status,
    expected,
    (body?.action || search) + ": " + JSON.stringify(out.error),
  );
  passed++;
  return out;
}
const user = (action, fields = {}, token, expected) =>
  call(account.POST, { action, ...fields }, token, expected);
const get = (token, search = "?action=catalog", status) =>
  call(classroom.GET, null, token, status, search);
const post = (action, token, status) =>
  call(classroom.POST, { action, courseId: "course", lessonId: "premium" }, token, status);
const pay = (fields, token, status) => call(checkout.POST, fields, token, status);
const login = (identifier, password = data.password, status = 200) =>
  user("login", { identifier, password }, null, status);
await user("register", { ...data, dob: "2001-02-29" }, null, 400);
await user("register", { ...data, password: "short" }, null, 400);
await user("register", { ...data, role: "student", studentId: "admission" }, null, 201);
await user("register", { ...data, username: "second" }, null, 409);
await user("register", { ...data, email: "other@example.test" }, null, 409);
assert.equal(docs("student_admissions").size, 0);
const row = [...docs("online_learners").values()][0];
assert(!JSON.stringify(row).includes(data.password));
assert(!("role" in row));
await login(data.username, "bad", 401);
const first = await login(data.email);
const { token, learner } = await login(data.username.toLowerCase());
assert.equal(first.learner.$id, learner.$id);
assert.deepEqual(Object.keys(learner).sort(), ["$id", "dob", "email", "name", "username"]);
await user("me", {}, first.token, 401);
await user("me", {}, token);
await user("me", {}, token + "x", 401);
await call(portal.GET, null, token, 401);
await get(token, "?action=profile", 401);
await user("update", { name: "New Name", dob: data.dob }, token);
assert.equal((await user("me", {}, token)).learner.name, "New Name");
docs("student_admissions").set("admission", {
  $id: "admission",
  studentId: "student-test",
  username: "student",
  password: "portalpass",
  courseCode: "DCA",
});
const original = await call(portal.POST, { username: "student", password: "portalpass" });
assert.equal((await call(portal.GET, null, original.token)).student.$id, "admission");
await user("me", {}, original.token, 401);
if (process.argv.includes("--privacy")) {
  const marks = await api("get-student");
  const franchise = await api("fetch-franchise-data");
  await call(franchise.GET, null, token, 401);
  await call(marks.GET, null, token, 401, "?id=student-test");
  await call(marks.GET, null, original.token, 403, "?id=unrelated");
  const own = await call(marks.GET, null, original.token, 200, "?id=student-test");
  assert.equal(own.studentId, "student-test");
  assert(!("password" in own));
  for (const name of ["check-env", "test-db", "debug-appwrite"]) {
    assert.equal((await (await api(name)).GET()).status, 404);
  }
}
docs(C.courses).set("course", {
  $id: "course",
  title: "DCA",
  status: "published",
  pricePaise: 25000,
  admissionRefs: ["DCA"],
});
docs(C.courses).set("draft", { $id: "draft", status: "draft" });
docs(C.lessons).set("intro", {
  $id: "intro",
  source: "upload",
  sourceId: "v1",
  courseId: "course",
});
docs(C.lessons).set("premium", {
  $id: "premium",
  source: "upload",
  sourceId: "v2",
  courseId: "course",
});
assert.equal((await get(token)).courses[0].admitted, false);
assert.equal((await get(original.token)).courses[0].admitted, true);
assert.equal((await get(null)).courses.length, 1);
await get(token, "?action=detail&id=draft", 404);
await post("play", null, 403);
await post("play", token, 403);
await post("complete", token, 403);
await call(classroom.POST, { action: "play", courseId: "course", lessonId: "intro" }, token);
await pay({ action: "create", courseId: "course" }, null, 401);
await pay({ action: "create", courseId: "course" }, original.token);
const { ticket } = await pay({ action: "create", courseId: "course" }, token);
await pay({ action: "order", ticket: ticket + "bad" }, null, 401);
const purchase = await pay({ action: "order", ticket, courseId: "draft", amount: 1 });
assert.equal(purchase.amount, 25000);
await post("play", token, 403);
const verification = { action: "verify", ticket, paymentId: "p1", orderId: purchase.orderId };
await pay({ ...verification, signature: "bad" }, null, 400);
const signature = createHmac("sha256", "fake")
  .update(purchase.orderId + "|p1")
  .digest("hex");
await pay({ ...verification, signature }, null, 409);
paid = true;
assert.equal((await pay({ ...verification, signature })).owned, true);
await pay({ action: "recover", ticket });
assert.equal((await get(token)).courses[0].owned, true);
assert.equal((await get(original.token)).courses[0].owned, false);
assert((await post("play", token)).url.includes("private-test-token"));
await post("complete", token);
await post("complete", token);
assert.equal((await get(token)).courses[0].completedCount, 1);
assert.equal((await get(token, "?action=detail&id=course")).lessons[1].completed, true);
await user("register", { ...data, username: "other", email: "other@example.test" }, null, 201);
const other = await login("other");
assert.equal((await get(other.token)).courses[0].owned, false);
assert.equal((await get(other.token)).courses[0].completedCount, 0);
await post("play", other.token, 403);
const changes = { name: data.name, dob: data.dob, newPassword: "A different password here" };
await user("update", { ...changes, password: "wrong" }, token, 401);
const updated = await user("update", { ...changes, password: data.password }, token);
await user("me", {}, token, 401);
await user("me", {}, updated.token);
await login(data.username, data.password, 401);
const next = await login(data.email, changes.newPassword);
assert.equal((await get(next.token)).courses[0].owned, true);
await user("logout", {}, next.token);
await user("me", {}, next.token, 401);
await get(next.token, "?action=catalog", 401);
docs("online_learners").get(other.learner.$id).expiresAt = 1;
await user("me", {}, other.token, 401);
for (let i = 0; i < 12; i++) await login("nobody", "test", 401);
await login("nobody", "test", 429);
console.log("Passed", passed, "API requests and all ownership, privacy and payment assertions.");