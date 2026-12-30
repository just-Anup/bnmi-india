import { Client, Databases, IndexType } from "node-appwrite";
import { setTimeout as sleep } from "node:timers/promises";

function env(key) {
  if (!process.env[key]) throw new Error("Missing " + key + " in website environment");
  return process.env[key].trim();
}
const id = env("NEXT_PUBLIC_APPWRITE_DATABASE_ID");
const db = new Databases(
  new Client()
    .setEndpoint(env("NEXT_PUBLIC_APPWRITE_ENDPOINT"))
    .setProject(env("NEXT_PUBLIC_APPWRITE_PROJECT_ID"))
    .setKey(process.env.BNMI_SETUP_KEY || env("APPWRITE_API_KEY")),
);

async function ensure(read, create, check, label) {
  let item;
  try {
    item = await read();
  } catch (e) {
    if (e.code !== 404) throw e;
    item = await create();
  }
  for (let n = 0; item.status && item.status !== "available" && n < 90; n++) {
    if (["failed", "stuck", "deleting"].includes(item.status)) break;
    await sleep(1500);
    item = await read();
  }
  if ((item.status && item.status !== "available") || !check(item))
    throw new Error("Inspect " + label + " in Appwrite. No existing fields were changed.");
  console.log("Ready", label);
}

async function collection(col, fields, unique = []) {
  await ensure(
    () => db.getCollection(id, col),
    () => db.createCollection(id, col, col, [], false, true),
    (c) =>
      c.enabled &&
      !c.documentSecurity &&
      c.$permissions?.length === 0 &&
      c.attributes.every((a) => Object.hasOwn(fields, a.key)),
    col,
  );
  for (const [key, size] of Object.entries(fields)) {
    await ensure(
      () => db.getAttribute(id, col, key),
      () =>
        size
          ? db.createStringAttribute(id, col, key, size, true)
          : db.createIntegerAttribute(id, col, key, true),
      (a) =>
        a.required &&
        !a.array &&
        (size ? a.type === "string" && a.size >= size : a.type === "integer"),
      col + "." + key,
    );
  }
  for (const key of unique) {
    const name = "unique_" + key;
    await ensure(
      () => db.getIndex(id, col, name),
      () => db.createIndex(id, col, name, IndexType.Unique, [key]),
      (i) => i.type === "unique" && i.attributes.length === 1 && i.attributes[0] === key,
      col + "." + name,
    );
  }
}

try {
  for (const col of ["6b164e97003991d595e1", "6b164f7a001cbafb50ce"]) {
    const a = await db.getAttribute(id, col, "studentId");
    if (a.type !== "string" || a.size < 23 || a.array || a.status !== "available")
      throw new Error("Check studentId length in " + col + ". Keep all existing data.");
  }
  await collection("online_auth_limits", { hits: 0 });
  await collection(
    "online_learners",
    {
      name: 100,
      username: 32,
      email: 254,
      dob: 10,
      passHash: 180,
      sessionHash: 64,
      expiresAt: 0,
    },
    ["username", "email"],
  );
  console.log("Learner setup complete. No student records were modified.");
} catch (err) {
  console.error("Setup stopped.", err.code || "", err.type || "", err.message);
  process.exitCode = 1;
}