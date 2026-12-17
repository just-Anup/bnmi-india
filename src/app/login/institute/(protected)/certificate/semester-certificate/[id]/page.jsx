"use client";

import ApprovedPrint from "@/lib/bnmi-designs/ApprovedPrint";

import Old from "./Old";

import New from "./New";

export const dynamic = "force-dynamic";

export default function Page() {
  return (
    <ApprovedPrint
      type="semester-certificate"
      Old={Old}
      New={New}
      image="/bnmi-designs/new/semester-certificate.jpeg"
    />
  );
}
