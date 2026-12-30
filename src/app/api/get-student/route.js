import {
  DB,
  Query,
  services,
  student,
  safeProfile,
  json,
  errorResponse,
} from "@/lib/learning-server";

export const runtime = "nodejs";

export async function GET(request) {
  try {
    // Connect to Appwrite

    const { db } = services();

    // Verify admitted student session

    const { profile } = await student(
      request,
      db,
      true
    );

    // Read requested student ID

    const id = new URL(
      request.url
    ).searchParams.get("id");

    const ownId = String(
      profile.studentId || profile.$id
    );

    // Prevent access to other students

    if (!id || id !== ownId) {
      return json(
        {
          error: "Access denied.",
        },
        403
      );
    }

    // Fetch examination marks

    const marks = await db.listDocuments(
      DB,
      "exam_results",
      [
        Query.equal(
          "studentId",
          ownId
        ),

        Query.limit(1),
      ]
    );

    const raw =
      marks.documents[0]?.marksArray;

    const parsed =
      typeof raw === "string" && raw
        ? JSON.parse(raw)
        : raw;

    // Fetch franchise information

    let centre;

    if (profile.franchiseId) {
      const result =
        await db.listDocuments(
          DB,
          "franchise_approved",
          [
            Query.equal(
              "franchiseId",
              profile.franchiseId
            ),

            Query.limit(1),
          ]
        );

      centre = result.documents[0];
    }

    // Return authorised student details

    return json({
      ...safeProfile(profile),

      studentId: ownId,

      marksArray:
        Array.isArray(parsed)
          ? parsed
          : [],

      logo:
        centre?.logo || null,

      franchiseSignature:
        centre?.signature || null,
    });

  } catch (error) {
    return errorResponse(error);
  }
}