"use client";

import {
  createContext,
  useContext,
  useMemo,
} from "react";

import {
  databases,
  account,
} from "@/lib/appwrite";

const Source =
  createContext(null);

export const PrintSource =
  Source.Provider;

export function usePrintSource() {
  const data =
    useContext(Source);

  return useMemo(() => {
    // Existing franchise and admin pages

    if (!data) {
      return {
        databases,
        account,
      };
    }

    // Student read-only documents

    return {
      account: {
        async get() {
          return {
            email: "",
          };
        },
      },

      databases: {
        async getDocument(
          _,
          collection,
          id
        ) {
          const document =
            data[collection]?.find(
              (row) =>
                row.$id === id
            );

          if (!document) {
            throw new Error(
              "Document unavailable."
            );
          }

          return document;
        },

        async listDocuments(
          _,
          collection,
          queries = []
        ) {
          const rows =
            data[collection] || [];

          const parsedQueries =
            queries.map((item) =>
              typeof item === "string"
                ? JSON.parse(item)
                : item
            );

          const cursor =
            parsedQueries.find(
              (query) =>
                query.method ===
                "cursorAfter"
            )?.values[0];

          const limit =
            parsedQueries.find(
              (query) =>
                query.method === "limit"
            )?.values[0] ||
            rows.length;

          const start = cursor
            ? rows.findIndex(
                (row) =>
                  row.$id === cursor
              ) + 1
            : 0;

          return {
            documents: rows.slice(
              start,

              start + limit
            ),

            total:
              rows.length,
          };
        },

        async updateDocument() {
          throw new Error(
            "Student documents are read only."
          );
        },
      },
    };
  }, [data]);
}