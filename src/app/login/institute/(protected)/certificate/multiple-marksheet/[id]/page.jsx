"use client";

import ApprovedPrint from "@/lib/bnmi-designs/ApprovedPrint";

import Old from "./Old";

import New from "./New";

export const dynamic = "force-dynamic";

export default function Page() {
  return (
    <ApprovedPrint
      type="multiple-marksheet"
      Old={Old}
      New={New}
      image="/bnmi-designs/new/multiple-marksheet.jpeg"
    />
  );
}
