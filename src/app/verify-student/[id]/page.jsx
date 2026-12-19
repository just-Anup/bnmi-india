import { redirect } from "next/navigation";

import {
  enrollmentNumber
} from "@/lib/enrollment.mjs";

export const dynamic = "force-dynamic";

export default async function VerifyStudent({
  params
}) {

  // Get student document ID
  const { id } = await params;

  // Check student ID
  if (!id) {
    redirect("/verify/verification");
  }

  // Generate enrollment number
  const enrollment = enrollmentNumber(id);

  // Handle invalid enrollment
  if (!enrollment) {
    redirect("/verify/verification");
  }

  // Redirect to enrollment verification page
  redirect(
    `/verify/verification?enrollment=${encodeURIComponent(enrollment)}`
  );

}