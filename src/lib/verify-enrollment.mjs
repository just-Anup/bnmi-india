import {
  enrollmentNumber
} from "./enrollment.mjs";

export async function verifyEnrollment(
  db,
  database,
  Query,
  id
) {

  // ========================================
  // READ DOCUMENT
  // ========================================

  const read = async (collection, key) => {

    if (!key) {
      return null;
    }

    try {

      return await db.getDocument(
        database,
        collection,
        key
      );

    } catch (error) {

      if (
        error.type === "document_not_found" ||
        error.type === "row_not_found"
      ) {
        return null;
      }

      throw error;
    }
  };

  // ========================================
  // FETCH STUDENT
  // ========================================

  const student = await read(
    "student_admissions",
    id
  );

  if (!student) {
    return null;
  }

  // ========================================
  // GET LATEST RECORD
  // ========================================

  const latest = async (
    collection,
    filters = []
  ) => {

    const result = await db.listDocuments(
      database,
      collection,
      [
        Query.equal("studentId", id),

        ...filters,

        Query.orderDesc("$createdAt"),

        Query.limit(1)
      ]
    );

    return result.documents[0];
  };

  // ========================================
  // FETCH CERTIFICATE AND FRANCHISE
  // ========================================

  const [cert, center] = await Promise.all([

    latest(
      "certificates",
      [
        Query.equal("status", "approved")
      ]
    ),

    read(
      "franchise_approved",
      student.franchiseId
    )

  ]);

  // ========================================
  // CHECK CERTIFICATE APPROVAL
  // ========================================

  const approved =
    cert?.status === "approved" &&
    cert.studentId === id;

  // ========================================
  // FETCH EXAM RESULT
  // ========================================

  const exam = approved
    ? await latest("exam_results")
    : null;

  const matching =
    exam?.studentId === id &&
    (
      !cert?.semesterNumber ||
      Number(cert.semesterNumber) ===
      Number(exam?.semesterNumber)
    );

  // ========================================
  // RETURN PUBLIC VERIFICATION DETAILS
  // ========================================

  return {

    enrollmentNumber: enrollmentNumber(
      student.$id
    ),

    studentName: student.studentName,

    courseName: student.courseName,

    instituteName:
      center?.instituteName ||
      student.instituteName,

    photoId: student.photoId,

    duration:
      (approved && cert.duration) ||
      student.duration ||
      "",

    certificate: approved
      ? {

          certificateNo:
            cert.certificateNo,

          issueDate:
            cert.issueDate,

          grade:
            cert.grade ||
            (matching ? exam.grade : null),

          percentage:
            cert.percentage ??
            (
              matching
                ? exam.percentage
                : null
            )

        }
      : null,

    center: center && {

      logo: center.logo,

      email: center.email,

      mobile: center.mobile,

      city: center.city,

      address: center.address

    }

  };
}