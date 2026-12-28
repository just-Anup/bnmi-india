"use client";

import {
  useEffect,
  useState,
} from "react";

import dynamic from "next/dynamic";

import {
  useParams,
} from "next/navigation";

import {
  request,
} from "@/lib/exam-client";

import {
  PrintSource,
} from "@/lib/bnmi-designs/PrintSource";

// ==========================================
// EXISTING CERTIFICATE DESIGNS
// ==========================================

const views = {
  "single-certificate-old": dynamic(
    () =>
      import(
        "@/app/login/institute/(protected)/certificate/print/[id]/Old"
      )
  ),

  "single-certificate-new": dynamic(
    () =>
      import(
        "@/app/login/institute/(protected)/certificate/print/[id]/New"
      )
  ),

  "single-marksheet-old": dynamic(
    () =>
      import(
        "@/app/login/institute/(protected)/certificate/marksheet/[id]/Old"
      )
  ),

  "single-marksheet-new": dynamic(
    () =>
      import(
        "@/app/login/institute/(protected)/certificate/marksheet/[id]/New"
      )
  ),

  "multiple-certificate-old": dynamic(
    () =>
      import(
        "@/app/login/institute/(protected)/certificate/multiple-certificate/[id]/Old"
      )
  ),

  "multiple-certificate-new": dynamic(
    () =>
      import(
        "@/app/login/institute/(protected)/certificate/multiple-certificate/[id]/New"
      )
  ),

  "multiple-marksheet-old": dynamic(
    () =>
      import(
        "@/app/login/institute/(protected)/certificate/multiple-marksheet/[id]/Old"
      )
  ),

  "multiple-marksheet-new": dynamic(
    () =>
      import(
        "@/app/login/institute/(protected)/certificate/multiple-marksheet/[id]/New"
      )
  ),

  "beauty-certificate-old": dynamic(
    () =>
      import(
        "@/app/login/institute/(protected)/certificate/beauty-certificate/[id]/Old"
      )
  ),

  "beauty-certificate-new": dynamic(
    () =>
      import(
        "@/app/login/institute/(protected)/certificate/beauty-certificate/[id]/New"
      )
  ),

  "beauty-marksheet-old": dynamic(
    () =>
      import(
        "@/app/login/institute/(protected)/certificate/beauty-marksheet/[id]/Old"
      )
  ),

  "beauty-marksheet-new": dynamic(
    () =>
      import(
        "@/app/login/institute/(protected)/certificate/beauty-marksheet/[id]/New"
      )
  ),
};

// ==========================================
// STUDENT DOCUMENT PAGE
// ==========================================

export default function DocumentPage() {
  const { id } = useParams();

  const [state, setState] =
    useState(null);

  useEffect(() => {
    let active = true;

    const kind =
      new URLSearchParams(
        window.location.search
      ).get("view");

    request(
      "document",

      {
        certId: id,
      }
    )
      .then(
        ({
          cert,
          data,
        }) => {
          const viewKey = [
            cert.courseType,

            kind,

            cert.certificateDesign ||
              "old",
          ].join("-");

          const View =
            views[viewKey];

          if (!View) {
            throw new Error(
              "Document unavailable."
            );
          }

          if (active) {
            setState({
              id,
              cert,
              data,
              View,
            });
          }
        }
      )
      .catch((error) => {
        if (active) {
          setState({
            id,

            error:
              error.message,
          });
        }
      });

    return () => {
      active = false;
    };
  }, [id]);

  // ========================================
  // LOADING
  // ========================================

  if (
    !state ||
    state.id !== id
  ) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-950 text-white">
        <div className="mb-5 h-12 w-12 animate-spin rounded-full border-4 border-orange-400 border-t-transparent" />

        <p>
          Checking certificate approval...
        </p>
      </div>
    );
  }

  // ========================================
  // ERROR
  // ========================================

  if (state.error) {
    return (
      <div className="p-8">
        <p
          role="alert"
          className="text-red-600"
        >
          {state.error}
        </p>
      </div>
    );
  }

  // ========================================
  // APPROVED DOCUMENT
  // ========================================

  const {
    View,
    cert,
    data,
  } = state;

  return (
    <PrintSource value={data}>
      <View
        approvedRecord={cert}
      />
    </PrintSource>
  );
}