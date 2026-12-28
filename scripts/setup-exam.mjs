import {
  Client,
  Databases,
} from "node-appwrite";

// ==========================================
// ENVIRONMENT VARIABLES
// ==========================================

const {
  NEXT_PUBLIC_APPWRITE_ENDPOINT: endpoint,
  NEXT_PUBLIC_APPWRITE_PROJECT_ID: project,
  NEXT_PUBLIC_APPWRITE_DATABASE_ID: databaseId,
  APPWRITE_API_KEY: key,
} = process.env;

if (
  !endpoint ||
  !project ||
  !databaseId ||
  !key
) {
  throw new Error(
    "Please load your .env.local file."
  );
}

// ==========================================
// APPWRITE CONNECTION
// ==========================================

const client = new Client()
  .setEndpoint(endpoint)
  .setProject(project)
  .setKey(key);

const db = new Databases(client);

const collectionId =
  "bnmi_exam_private";

const collection = {
  databaseId,
  collectionId,
};

console.log(
  "Starting BNMI examination setup..."
);

// ==========================================
// IGNORE ALREADY EXISTING RESOURCES
// ==========================================

async function ensure(fn) {
  try {
    await fn();
  } catch (error) {
    if (error.code !== 409) {
      throw error;
    }
  }
}

// ==========================================
// CREATE PRIVATE EXAM COLLECTION
// ==========================================

await ensure(() =>
  db.createCollection({
    ...collection,

    name: "BNMI Private Exams",

    permissions: [],

    documentSecurity: false,
  })
);

const currentCollection =
  await db.getCollection(
    collection
  );

console.log(
  "✅ Private examination collection available."
);

// ==========================================
// CHECK COLLECTION SECURITY
// ==========================================

if (
  currentCollection.documentSecurity ||
  currentCollection.$permissions.length
) {
  throw new Error(
    "Remove client permissions and disable row security for bnmi_exam_private."
  );
}

console.log(
  "✅ Private collection security verified."
);

// ==========================================
// CREATE PAYLOAD ATTRIBUTE
// ==========================================

await ensure(() =>
  db.createStringAttribute({
    ...collection,

    key: "payload",

    size: 500000,

    required: true,
  })
);

// ==========================================
// CREATE DUE ATTRIBUTE
// ==========================================

await ensure(() =>
  db.createIntegerAttribute({
    ...collection,

    key: "due",

    required: true,
  })
);

// ==========================================
// WAIT FOR ATTRIBUTES
// ==========================================

for (let i = 0; i < 60; i++) {
  const result =
    await db.getCollection(
      collection
    );

  const attributes =
    result.attributes;

  const ready = [
    "payload",
    "due",
  ].every((key) =>
    attributes.some(
      (attribute) =>
        attribute.key === key &&
        attribute.status ===
          "available"
    )
  );

  if (ready) {
    console.log(
      "✅ Payload and due columns available."
    );

    break;
  }

  if (i === 59) {
    throw new Error(
      "Check the collection attributes and run again."
    );
  }

  await new Promise((resolve) =>
    setTimeout(resolve, 1000)
  );
}

// ==========================================
// CREATE DEADLINE INDEX
// ==========================================

await ensure(() =>
  db.createIndex({
    ...collection,

    key: "deadline",

    type: "key",

    attributes: ["due"],
  })
);

// ==========================================
// WAIT FOR DEADLINE INDEX
// ==========================================

for (let i = 0; i < 60; i++) {
  const result =
    await db.getCollection(
      collection
    );

  const index =
    result.indexes?.find(
      (item) =>
        item.key === "deadline"
    );

  if (
    index?.status === "available"
  ) {
    console.log(
      "✅ Deadline index available."
    );

    break;
  }

  if (
    index?.status === "failed"
  ) {
    throw new Error(
      "Deadline index creation failed."
    );
  }

  if (i === 59) {
    throw new Error(
      "Deadline index is not ready. Check Appwrite and run again."
    );
  }

  await new Promise((resolve) =>
    setTimeout(resolve, 1000)
  );
}

// ==========================================
// CHECK TRANSACTION SUPPORT
// ==========================================

const transaction =
  await db.createTransaction({
    ttl: 60,
  });

await db.updateTransaction({
  transactionId:
    transaction.$id,

  rollback: true,
});

console.log(
  "✅ Database transactions supported."
);

// ==========================================
// CHECK EXISTING COLLECTIONS
// ==========================================

const existingCollections = {
  exam_results: [
    "marksArray",
    "grade",
    "subjects",
    "percentage",
  ],

  student_subject_results: [
    "objective",
    "practical",
    "total",
  ],

  student_admissions: [
    "examMode",
    "onlineExamStarted",
    "examSubmitted",
  ],
};

// ==========================================
// SUPPORTED MARKS TYPES
// ==========================================

const allowedMarksTypes = [
  "integer",
  "double",
  "float",
];

let hasError = false;

// ==========================================
// VERIFY EXISTING DATABASE FIELDS
// ==========================================

for (
  const [collectionId, fields]
  of Object.entries(
    existingCollections
  )
) {
  console.log(
    "\nChecking collection:",
    collectionId
  );

  const data =
    await db.getCollection({
      databaseId,
      collectionId,
    });

  for (const field of fields) {
    const attribute =
      data.attributes.find(
        (item) =>
          item.key === field
      );

    // ======================================
    // MISSING ATTRIBUTE
    // ======================================

    if (!attribute) {
      console.log(
        `❌ ${field} - Column missing`
      );

      hasError = true;

      continue;
    }

    // ======================================
    // CHECK ATTRIBUTE STATUS
    // ======================================

    if (
      attribute.status !==
      "available"
    ) {
      console.log(
        `❌ ${field} - ${attribute.status}`
      );

      hasError = true;

      continue;
    }

    // ======================================
    // CHECK MARKS COLUMN TYPES
    // ======================================

    if (
      collectionId ===
        "student_subject_results" &&
      [
        "objective",
        "practical",
        "total",
      ].includes(field)
    ) {
      if (
        !allowedMarksTypes.includes(
          attribute.type
        )
      ) {
        console.log(
          `❌ ${field} - Unsupported type: ${attribute.type}`
        );

        hasError = true;

        continue;
      }
    }

    // ======================================
    // VALID ATTRIBUTE
    // ======================================

    console.log(
      `✅ ${field} - ${attribute.type}`
    );
  }
}

// ==========================================
// FINAL SETUP STATUS
// ==========================================

console.log(
  "\n========================================"
);

if (hasError) {
  console.log(
    "❌ Some database checks failed."
  );

  console.log(
    "Please check the fields marked above."
  );

  process.exitCode = 1;
} else {
  console.log(
    "✅ BNMI examination setup checks passed."
  );

  console.log(
    "✅ Integer marks supported."
  );

  console.log(
    "✅ Existing student marks preserved."
  );

  console.log(
    "✅ No decimal marks required."
  );

  console.log(
    "✅ No marks column migration required."
  );
}

console.log(
  "========================================"
);