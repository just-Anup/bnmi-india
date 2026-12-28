"use client";

import {
  learningApi,
} from "./learning-client";

import {
  databases,
} from "./appwrite";

import {
  Query,
} from "appwrite";

// ==========================================
// ADMIN AND FRANCHISE API
// ==========================================

export function staff(
  action,
  body = {}
) {
  return learningApi(
    "/api/online-exam",

    {
      ...body,
      action,
    },

    true
  );
}

// ==========================================
// FETCH ALL APPWRITE DOCUMENTS
// ==========================================

export async function all(
  collection,
  queries = []
) {
  const documents = [];

  while (true) {
    const page =
      await databases.listDocuments(
        process.env
          .NEXT_PUBLIC_APPWRITE_DATABASE_ID,

        collection,

        [
          ...queries,

          Query.limit(100),

          ...(
            documents.length
              ? [
                  Query.cursorAfter(
                    documents.at(-1).$id
                  ),
                ]
              : []
          ),
        ]
      );

    documents.push(
      ...page.documents
    );

    if (
      page.documents.length < 100
    ) {
      break;
    }
  }

  return {
    documents,
  };
}

// ==========================================
// STUDENT EXAMINATION API
// ==========================================

export async function request(
  action,
  body = {}
) {
  const response = await fetch(
    "/api/online-exam",

    {
      method: "POST",

      headers: {
        "Content-Type":
          "application/json",
      },

      credentials: "same-origin",

      body: JSON.stringify({
        ...body,
        action,
      }),

      cache: "no-store",

      signal:
        AbortSignal.timeout(55000),
    }
  );

  const data =
    await response.json();

  if (!response.ok) {
    throw new Error(
      data.error ||
      "Exam service unavailable."
    );
  }

  return data;
}