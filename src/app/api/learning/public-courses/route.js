import {
  services,
  C,
  Query,
  list,
  courseView,
  json,
  errorResponse,
} from "@/lib/learning-server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { db } = services();

    const rows = await list(
      db,
      C.courses,
      [
        Query.equal(
          "status",
          "published"
        ),

        Query.orderDesc("$createdAt"),
      ]
    );

    return json({
      courses: rows.map((c) => ({
        ...courseView(c),

        price: c.pricePaise / 100,

        thumbnailUrl: c.thumbnail,

        instructorName: c.instructor,
      })),
    });
  } catch (e) {
    return errorResponse(e);
  }
}