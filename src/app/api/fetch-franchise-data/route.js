import {
  admin,
  services,
  list,
  Query,
  json,
  errorResponse,
} from "@/lib/learning-server";

export const runtime = "nodejs";

export async function GET(request) {
  try {
    // Verify BNMI administrator

    await admin(request);

    // Connect to Appwrite

    const { db } = services();

    // Fetch all documents with pagination

    const read = (collection) =>
      list(
        db,
        collection,
        [
          Query.orderDesc("$createdAt"),
        ]
      );

    // Fetch all three collections

    const [
      pending,
      approved,
      rejected,
    ] = await Promise.all([
      read("franchise_requests"),

      read("franchise_approved"),

      read("franchise_rejected"),
    ]);

    // Return franchise records

    return json({
      success: true,

      pending,

      approved,

      rejected,
    });

  } catch (error) {
    return errorResponse(error);
  }
}