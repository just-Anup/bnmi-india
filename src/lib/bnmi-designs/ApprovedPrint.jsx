"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { databases } from "@/lib/appwrite";
import { resolvePrint } from "./designs.mjs";

export default function ApprovedPrint({
  type,
  Old,
  New,
  image
}) {
  const { id } = useParams();

  const [state, setState] = useState(null);

  const [selection, select] = useState(null);

  const semester = type.startsWith("semester-");

  useEffect(() => {
    let active = true;

    async function read() {
      try {
        const cert = await databases.getDocument(
          process.env.NEXT_PUBLIC_APPWRITE_DATABASE_ID,
          "certificates",
          id
        );

        const requested =
          selection?.id === id
            ? selection.number
            : new URLSearchParams(
                window.location.search
              ).get("semester");

        const result = resolvePrint(
          cert,
          semester,
          requested
        );

        // Check whether the new background exists
        if (result.version === "new") {
          const background = new Image();

          background.src = image;

          try {
            await background.decode();
          } catch {
            throw new Error(
              "Cannot load the approved template. Please check " +
                image
            );
          }
        }

        if (active) {
          setState({
            ...result,
            id
          });
        }

      } catch (error) {
        if (active) {
          setState({
            id,
            error:
              error.message ||
              "Unable to open this document."
          });
        }
      }
    }

    if (id) read();

    return () => {
      active = false;
    };
  }, [id, selection, semester, image]);

  if (!state || state.id !== id) {
    return (
      <p className="p-8">
        Loading approved design...
      </p>
    );
  }

  if (state.error) {
    return (
      <p
        role="alert"
        className="p-8 text-red-700"
      >
        {state.error}
      </p>
    );
  }

  const Layout =
    state.version === "new" ? New : Old;

  return (
    <>
      {state.semesters.length > 1 && (
        <label className="flex items-center justify-center gap-3 bg-slate-50 p-3 text-slate-800 print:hidden">

          Approved semester

          <select
            className="rounded border bg-white px-3 py-2"
            value={state.record.semesterNumber}

            onChange={(event) => {
              const number = event.target.value;

              const url = new URL(
                window.location.href
              );

              url.searchParams.set(
                "semester",
                number
              );

              window.history.replaceState(
                window.history.state,
                "",
                url
              );

              setState(null);

              select({
                id,
                number
              });
            }}
          >
            {state.semesters.map(n => (
              <option key={n} value={n}>
                Semester {n}
              </option>
            ))}
          </select>
        </label>
      )}

      <Layout
        key={
          id + "-" + state.record.semesterNumber
        }
        approvedRecord={state.record}
      />
    </>
  );
}
