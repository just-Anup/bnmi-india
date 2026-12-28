  "use client";

  import {
  CorrectionPanel,
} from "@/lib/ExamCorrections";

  export const dynamic = "force-dynamic";

  import { useEffect, useState } from "react";
  import { databases } from "@/lib/appwrite";
  import { Query } from "appwrite";
import {
  staff,
} from "@/lib/exam-client";
  import {
    design,
    approvalFields,
    historyOf
  } from "@/lib/bnmi-designs/designs.mjs";


  const DATABASE_ID = process.env.NEXT_PUBLIC_APPWRITE_DATABASE_ID;
  const CERT_COLLECTION = "certificates";
  const BUCKET_ID = "6986e8a4001925504f6b";


  export default function CertificateApprovalPage() {

    const [certificates, setCertificates] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState("");

    const LIMIT = 10;

    const [page, setPage] = useState(0);

    const [hasMore, setHasMore] = useState(false);


    // ===============================
    // ✅ MARKSHEET PRINT
    // ===============================
    const printMarksheet = async (
    cert,
    semester = cert.semesterNumber
  ) => {
      try {

        let studentData = null;
        let franchiseData = null;

        // ===============================
        // 🔹 FETCH STUDENT
        // ===============================
        if (cert.studentId) {
          studentData = await databases.getDocument(
            DATABASE_ID,
            "student_admissions",
            cert.studentId
          );
        } else {
          const res = await databases.listDocuments(
            DATABASE_ID,
            "student_admissions",
            [Query.equal("studentName", cert.studentName)]
          );

          if (!res.documents.length) {
            alert("Student not found");
            return;
          }

          studentData = res.documents[0];
        }

        // ===============================
        // 🔹 FETCH FRANCHISE
        // ===============================
        const franchiseRes = await databases.listDocuments(
          DATABASE_ID,
          "franchise_approved",
          [Query.equal("email", studentData.franchiseEmail)]
        );

        if (franchiseRes.documents.length > 0) {
          franchiseData = franchiseRes.documents[0];
        }

        // ===============================
        // 🔥 FETCH COURSE DURATION
        // ===============================
        let courseDuration = "";

        try {
          if (studentData.courseType === "beauty") {
            const res = await databases.listDocuments(
              DATABASE_ID,
              "beauty_courses_single",
              [
                Query.equal("courseName", studentData.courseName),
                Query.equal("franchiseEmail", studentData.franchiseEmail)
              ]
            );
            if (res.documents.length > 0) {
              courseDuration = res.documents[0].duration || "";
            }

          } else if (studentData.courseType === "single") {
            const res = await databases.listDocuments(
              DATABASE_ID,
              "courses_single",
              [
                Query.equal("courseName", studentData.courseName),
                Query.equal("franchiseEmail", studentData.franchiseEmail)
              ]
            );
            if (res.documents.length > 0) {
              courseDuration = res.documents[0].duration || "";
            }

          } else if (studentData.courseType === "multiple") {
            const res = await databases.listDocuments(
              DATABASE_ID,
              "course_master_multiple",
              [
                Query.equal("courseName", studentData.courseName)
              ]
            );
            if (res.documents.length > 0) {
              courseDuration = res.documents[0].duration || "";
            }
          }
        } catch (err) {
          console.log("COURSE DURATION ERROR:", err);
        }

        // ===============================
        // 🔥 SUBJECT LIST
        // ===============================
        let subjectList = [];

        if (
          studentData.courseType === "single" ||
          studentData.courseType === "beauty"
        ) {
          subjectList = [
            studentData.subjects
              ?.split(",")
              .map((s) => s.trim())
              .join(", "),
          ];
        } else {
          subjectList =
            studentData.subjects
              ?.split(",")
              .map((s) => s.trim()) || [];
        }

        // ===============================
        // 🔥 MARKS PARSE
        // ===============================
        let parsedMarks = [];

        try {
          if (typeof cert.marks === "string" && cert.marks.startsWith("[")) {
            parsedMarks = JSON.parse(cert.marks);
          } else if (!isNaN(cert.marks)) {
            parsedMarks = [
              {
                subject: subjectList[0] || "Subject",
                theory: Number(cert.marks),
                practical: 0,
              },
            ];
          } else if (Array.isArray(cert.marks)) {
            parsedMarks = cert.marks;
          }
        } catch (err) {
          console.log("MARK PARSE ERROR:", err);
        }

        // ===============================
        // 🔥 FORMAT MARKS
        // ===============================
        const formattedMarks = parsedMarks.map((m, index) => ({
          subject:
            subjectList[index] ||
            m.subject ||
            `Subject ${index + 1}`,

          objective: Number(m.theory || m.objective || 0),
          practical: Number(m.practical || 0),

          total:
            Number(m.theory || m.objective || 0) +
            Number(m.practical || 0),
        }));

        // ===============================
        // 🔥 FINAL MARKS LOGIC
        // ===============================
        let marksArray = [];

        if (studentData.courseType === "semester") {

      const student = await databases.getDocument(
    DATABASE_ID,
    "student_admissions",
    cert.studentId
  );


  const sem = Number(semester);

          const resultRes = await databases.listDocuments(
            DATABASE_ID,
            "exam_results",
            [
              Query.equal("studentId", cert.studentId),
              Query.equal("resultStatus", "Approved"),
              Query.equal("certificateApplied", true),
              Query.equal("semesterNumber", sem)
            ]
          );

          if (!resultRes.documents.length) {
            alert("Result not found for this semester");
            return;
          }

          const result = resultRes.documents[0];

          marksArray =
            typeof result.marksArray === "string"
              ? JSON.parse(result.marksArray)
              : result.marksArray || [];

        } else {
          // ✅ SINGLE / BEAUTY / MULTIPLE
          marksArray = formattedMarks;
        }



        // ✅ VERIFY URL
        const verifyUrl =
          `https://www.bnmiindia.org/beauty-verification/${cert.studentId}`;




        const data = {

          ...studentData,
          ...cert,

          studentName:
            cert.studentName ||
            studentData.studentName ||
            "",

          fatherName:
            cert.fatherName ||
            studentData.fatherName ||
            "",

          motherName:
            cert.motherName ||
            studentData.motherName ||
            "",

          course:
            cert.course ||
            studentData.courseName ||
            "",

          duration:
            cert.duration ||
            studentData.duration ||
            studentData.courseDuration ||
            "",

          marks:
            cert.marks || "",

          grade:
            cert.grade || "",

          instituteName:
            cert.instituteName ||
            studentData.instituteName ||
            "",

          city:
            cert.city ||
            franchiseData?.city ||
            franchiseData?.address ||
            "",

          certificateNo:
            cert.certificateNo || "",

          issueDate:
            cert.issueDate || "",

          logo:
            cert.logo ||
            franchiseData?.logo ||
            "",

          ownerName:
            cert.ownerName ||
            franchiseData?.ownerName ||
            franchiseData?.owner ||
            franchiseData?.name ||
            "Controller",

          franchiseSignature:
            franchiseData?.signature || "",

          photoId:
            studentData.photoId || "",

          signatureId:
            studentData.signatureId || "",

          relationType:
            studentData.relationType ||
            "S/O",

          showFatherInCertificate:
            String(
              studentData.showFatherInCertificate
            ).toLowerCase() === "true",

          showMotherInCertificate:
            String(
              studentData.showMotherInCertificate
            ).toLowerCase() === "true",




          verifyUrl,



          studentId:
            cert.studentId,

          marksArray,

          courseType:
            studentData.courseType ||

            "",

  marksheetNo:
    cert.marksheetNo ||
    cert.certificateNo ||
    "",

          semesterNumber: Number(semester),

  selectedSemester: Number(semester),

          dob:
            studentData.dob ||

            "",

          coursePeriod:
            cert.duration ||
            studentData.duration || 
            studentData.courseDuration ||
            ""
        };
        // ===============================
        // ✅ SAVE + OPEN
        // ===============================
        localStorage.setItem("marksheetStudent", JSON.stringify(data));

        if (studentData.courseType === "beauty") {
          window.open(
            `/login/institute/certificate/beauty-marksheet/${cert.$id}`,
            "_blank"
          );

        } else if (studentData.courseType === "semester") {
          window.open(
            `/login/institute/certificate/semester-marksheet/${cert.$id}?semester=${Number(semester)}`,
            "_blank"
          );

        } else if (studentData.courseType === "multiple") {

          window.open(
            `/login/institute/certificate/multiple-marksheet/${cert.$id}`,
            "_blank"
          );

        } else {
          window.open(
            `/login/institute/certificate/marksheet/${cert.$id}`,
            "_blank"
          );
        }

      } catch (err) {
        console.error("MARKSHEET ERROR:", err);
        alert("Failed to generate marksheet");
      }
    };
    // ===============================
    // ✅ CERTIFICATE PRINT
    // ===============================
    const printCertificate = async (cert) => {

      try {

        let studentData = null;
        let franchiseData = null;

        // 🔹 FETCH STUDENT
        if (cert.studentId) {
          studentData = await databases.getDocument(
            DATABASE_ID,
            "student_admissions",
            cert.studentId
          );
        } else {
          const res = await databases.listDocuments(
            DATABASE_ID,
            "student_admissions",
            [Query.equal("studentName", cert.studentName)]
          );

          if (!res.documents.length) {
            alert("Student not found");
            return;
          }

          studentData = res.documents[0];
        }

        // 🔹 FETCH FRANCHISE
        const franchiseRes = await databases.listDocuments(
          DATABASE_ID,
          "franchise_approved",
          [Query.equal("email", studentData.franchiseEmail)]
        );

        if (franchiseRes.documents.length > 0) {
          franchiseData = franchiseRes.documents[0];
        }

        // ===============================
        // ✅ ONLY CHANGE — USE studentId
        // ===============================
        const verifyId = cert.studentId;

        const verifyUrl = `https://www.bnmiindia.org/beauty-verification/${cert.studentId}`;

        let finalMarks =
          cert.overallPercentage ??
          cert.marks;

        let finalGrade =
          cert.overallGrade ??
          cert.grade;



      if (studentData.courseType === "semester") {

    const resultRes = await databases.listDocuments(
      DATABASE_ID,
      "exam_results",
      [
        Query.equal("studentId", cert.studentId),
        Query.equal("semesterNumber", Number(cert.semesterNumber)),
        Query.equal("resultStatus", "Approved"),
        Query.limit(1)
      ]
    );

    if (resultRes.documents.length) {

      finalMarks = Number(resultRes.documents[0].percentage || 0);
      finalGrade = resultRes.documents[0].grade || "F";

    }

  }


        // ===============================
        // 🔥 FINAL DATA (UNCHANGED)
        // ===============================
        const data = {
          studentName: studentData.studentName || "",
          marks: finalMarks,
          grade: finalGrade,
          course: studentData.courseName || "",
          duration:
  cert.duration ||
  studentData.duration ||
  studentData.courseDuration ||
  "",
          signatureId: studentData.signatureId || "",

          fatherName: studentData.fatherName || "",
          motherName: studentData.motherName || "",

          showFatherInCertificate:
            String(studentData.showFatherInCertificate).toLowerCase() === "true",

          showMotherInCertificate:
            String(studentData.showMotherInCertificate).toLowerCase() === "true",



          relationType: studentData.relationType || "",
          photoId: studentData.photoId || "",
          instituteName: studentData.instituteName || "",
          semesterNumber:
            studentData.courseType === "semester"
              ? cert.semesterNumber
              : null,
          city: franchiseData?.city || "",
          address: franchiseData?.address || "",
          certificateNo: cert.certificateNo || "",
          issueDate: cert.issueDate || "",
          logo: franchiseData?.logo || "",
          ownerName:
            franchiseData?.ownerName ||
            franchiseData?.owner ||
            franchiseData?.name ||
            "",

          // ✅ KEEP SAME
          studentId: cert.studentId,


          verifyUrl
    
        };


        // 🔄 OPEN PAGE
        if (studentData.courseType === "beauty") {

          window.open(
            `/login/institute/certificate/beauty-certificate/${cert.$id}`,
            "_blank"
          );

        } else if (studentData.courseType === "semester") {

      localStorage.setItem(
          "certificateStudent",
          JSON.stringify(data)
      );

      window.open(
          `/login/institute/certificate/semester-certificate/${cert.$id}`,
          "_blank"
      );

  } else if (studentData.courseType === "multiple") {

          localStorage.setItem(
      "certificateStudent",
      JSON.stringify(data)
  );

          window.open(
            `/login/institute/certificate/multiple-certificate/${cert.$id}`,
            "_blank"
          );

        } else {
          

          window.open(
            `/login/institute/certificate/print/${cert.$id}`,
            "_blank"
          );
        }

      } catch (err) {
        console.error("CERT ERROR:", err);
        alert("Failed to open certificate");
      }
    };
 
    // ===============================
// 🔹 GLOBAL CERTIFICATE SEARCH
// ===============================

const [revision, setRevision] = useState(0);
const [loadError, setLoadError] = useState("");

// Refresh certificates
const loadCertificates = () => {
  setRevision((prev) => prev + 1);
};

// ===============================
// 🔹 LOAD CERTIFICATES
// ===============================

useEffect(() => {
  let cancelled = false;

  const term = search.trim();

  setLoading(true);
  setLoadError("");
  setCertificates([]);
  setHasMore(false);

  const timer = setTimeout(
    async () => {
      try {
        const queries = [];

        // ===============================
        // 🔍 SEARCH ALL CERTIFICATES
        // ===============================

        if (term) {
          queries.push(
            Query.or([
              Query.contains("studentName", term),
              Query.contains("franchiseName", term),
            ])
          );
        }

        // ===============================
        // 🔹 FETCH MATCHING CERTIFICATES
        // ===============================

        const res = await databases.listDocuments(
          DATABASE_ID,
          CERT_COLLECTION,
          [
            ...queries,

            Query.orderDesc("$createdAt"),

            Query.limit(LIMIT + 1),

            Query.offset(page * LIMIT),
          ]
        );

        if (cancelled) return;

        // Display 10 certificates per page
        setCertificates(
          res.documents.slice(0, LIMIT)
        );

        // Check whether another page exists
        setHasMore(
          res.documents.length > LIMIT
        );

      } catch (err) {
        if (cancelled) return;

        console.error(
          "CERTIFICATE SEARCH ERROR:",
          err
        );

        setLoadError(
          "Unable to load certificates. Please refresh and try again."
        );

      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    },

    // Wait 300ms after typing
    term ? 300 : 0
  );

  return () => {
    cancelled = true;
    clearTimeout(timer);
  };

}, [search, page, revision, LIMIT]);


    const calculateOverallPercentage = async (studentId) => {

      const res =
        await databases.listDocuments(
          DATABASE_ID,
          "exam_results",
          [
            Query.equal("studentId", studentId),

            Query.equal("resultStatus", "Approved"),

            Query.equal("certificateApplied", true),

            Query.orderAsc("semesterNumber"),

            Query.limit(100)
          ]
        );

      if (!res.documents.length) {
        return {
          percentage: 0,
          grade: "F",
          approvedSemesters: []
        };
      }

      const total = res.documents.reduce(
        (sum, r) => sum + Number(r.percentage || 0),
        0
      );

      const percentage = Number(
        (total / res.documents.length).toFixed(2)
      );

      let grade = "F";

      if (percentage >= 85) grade = "A+";
      else if (percentage >= 70) grade = "A";
      else if (percentage >= 55) grade = "B";
      else if (percentage >= 40) grade = "C";

      return {

        percentage,

        grade,

        approvedSemesters:
          res.documents
            .map(r => r.semesterNumber)
            .sort((a, b) => a - b)

      };

    };

    const promoteSemesterStudent = async (student) => {

      let current = Number(student.currentSemester || 1);

      let completed = Number(student.completedSemester || 0);

      const total = Number(student.totalSemesters || 1);

      completed = Math.min(completed + 1, total);

      let nextSemester = current;

      let status = "Active";

      if (completed >= total) {

        status = "Completed";

      } else {

        nextSemester = current + 1;

      }

      const updateData = {

        completedSemester: completed,

        currentSemester: nextSemester,

        courseStatus: status,

      };

      if (status === "Completed") {

        updateData.completedDate = new Date().toISOString();

      }

      await databases.updateDocument(

        DATABASE_ID,

        "student_admissions",

        student.$id,

        updateData

      );

    };

const approveSemesterResult = async (
  studentId,
  semester
) => {

  const res = await databases.listDocuments(
    DATABASE_ID,
    "exam_results",
    [
      Query.equal(
        "studentId",
        studentId
      ),

      Query.equal(
        "semesterNumber",
        Number(semester)
      ),

      Query.limit(1)
    ]
  );

  if (!res.documents.length) {
    throw new Error(
      `Result not found for Semester ${semester}`
    );
  }

  const result = res.documents[0];

  await databases.updateDocument(
    DATABASE_ID,
    "exam_results",
    result.$id,
    {
      resultStatus: "Approved",
      status: "approved",
      certificateApplied: true,
      approvedDate: new Date().toISOString()
    }
  );

  return result;
};



    const approveCertificate = async (id, listed) => {
      try {
        const cert = await databases.getDocument(
          DATABASE_ID,
          CERT_COLLECTION,
          id
        );

        if (
          cert.status !== "pending" ||
          cert.semesterNumber !== listed.semesterNumber ||
          cert.$updatedAt !== listed.$updatedAt
        ) {
          await loadCertificates();

          throw new Error(
            "Application changed. Review the refreshed list."
          );
        }

        // ✅ FETCH STUDENT
        const studentData = await databases.getDocument(
          DATABASE_ID,
          "student_admissions",
          cert.studentId
        );

        // ======================================
        // ✅ NEW SEMESTER APPROVAL FLOW
        // ======================================
      const matches = await databases.listDocuments(
          DATABASE_ID,
          "franchise_approved",
          [
            Query.equal(
              "email",
              studentData.franchiseEmail
            ),
            Query.limit(2)
          ]
        );

        if (matches.documents.length !== 1) {
          throw new Error(
            "Approval stopped. Check the franchise email and duplicate franchise records."
          );
        }

        const franchiseData =
          matches.documents[0];

        const preference = design(
          franchiseData.certificateDesign
        );

        if (
          studentData.courseType === "semester"
        ) {
          const franchise = franchiseData;

          historyOf(cert);

          // 1. Approve current semester result
      await approveSemesterResult(
          cert.studentId,
          cert.semesterNumber
      );

      // 2. Calculate overall average
      const avg = await calculateOverallPercentage(
          cert.studentId
      );

      
          

      // 4. Certificate Number
    const certificateNo =
  cert.certificateNo ||
  `CERT-${Date.now()}`;

      // 5. Issue Date
    const issueDate =
  cert.issueDate ||
  new Date()
    .toLocaleDateString("en-GB")
    .replace(/\//g, "-");

    // ======================================
// FETCH SEMESTER COURSE DURATION
// ======================================

// ======================================
// FETCH SEMESTER COURSE DURATION
// ======================================

let rawDuration =
  studentData.courseDuration ||
  "";

try {
  const courseCode =
    studentData.courseCode;

  if (courseCode) {
    const courseRes =
      await databases.listDocuments(
        DATABASE_ID,
        "franchise_semester_courses",
        [
          Query.equal(
            "courseCode",
            courseCode
          ),
          Query.limit(1)
        ]
      );

    if (courseRes.documents.length > 0) {
      rawDuration =
        courseRes.documents[0].duration ||
        rawDuration;
    }
  }

  // Fallback by course name
  if (!rawDuration) {
    const courseRes =
      await databases.listDocuments(
        DATABASE_ID,
        "franchise_semester_courses",
        [
          Query.equal(
            "courseName",
            studentData.courseName
          ),
          Query.limit(1)
        ]
      );

    if (courseRes.documents.length > 0) {
      rawDuration =
        courseRes.documents[0].duration ||
        "";
    }
  }

} catch (durationError) {
  console.error(
    "SEMESTER DURATION ERROR:",
    durationError
  );
}

// ======================================
// GENERATE COURSE PERIOD
// ======================================
// ======================================
// GENERATE COURSE PERIOD
// ======================================

let finalDuration = "";

if (rawDuration) {
  
const today = new Date();
today.setHours(0, 0, 0, 0);

const end = new Date(today);
const start = new Date(today);

const text = String(rawDuration || "").toLowerCase();
const durationNumber = parseInt(text.match(/\d+/)?.[0] || "1", 10);

// YEAR
if (text.includes("year")) {
  start.setFullYear(start.getFullYear() - durationNumber);
}

// MONTH
else if (text.includes("month")) {
  start.setMonth(start.getMonth() - durationNumber);
}

// DAYS — inclusive course duration
else if (text.includes("day")) {
  start.setDate(start.getDate() - durationNumber + 1);
}

const formatDate = (date) =>
  date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

finalDuration = `${formatDate(start)} To ${formatDate(end)}`;

}

console.log(
  "SEMESTER RAW DURATION:",
  rawDuration
);

console.log(
  "SEMESTER COURSE PERIOD:",
  finalDuration
);
    // ======================================
// UPDATE APPROVED SEMESTER RESULT
// ======================================

const semesterResultRes =
  await databases.listDocuments(
    DATABASE_ID,
    "exam_results",
    [
      Query.equal(
        "studentId",
        cert.studentId
      ),

      Query.equal(
        "semesterNumber",
        Number(cert.semesterNumber)
      ),

      Query.limit(1)
    ]
  );

if (semesterResultRes.documents.length > 0) {

  await databases.updateDocument(
    DATABASE_ID,
    "exam_results",
    semesterResultRes.documents[0].$id,
    {
      certificateNo: certificateNo,
      marksheetNo: certificateNo,
      percentage: Math.round(avg.percentage),
      grade: avg.grade
    }
  );

}


      // 6. Verification URL
      const verifyUrl =
          `https://www.bnmiindia.org/beauty-verification/${cert.studentId}`;

          console.log("Average =", avg);
  console.log("marks =", avg.percentage);
  console.log("typeof =", typeof avg.percentage);


      // 7. Update certificate
      await databases.updateDocument(
          DATABASE_ID,
          CERT_COLLECTION,
          id,
  {
    status: "approved",

    ...approvalFields(
      cert,
      preference,
      avg
    ),

    // Certificate Details
    // ===========================
    certificateNo,
    marksheetNo: certificateNo,
    issueDate,
    verifyUrl,

    // ===========================
    // Result
    // ===========================
    marks: Math.round(avg.percentage),
    percentage: Math.round(avg.percentage),
    grade: avg.grade,

    overallPercentage: Math.round(avg.percentage),
    overallGrade: avg.grade,

    approvedSemesters: avg.approvedSemesters
        .map(Number)
        .join(","),

    // ===========================
    // Student Details
    // ===========================
    studentId: cert.studentId,
    studentName: studentData.studentName || "",
    fatherName: studentData.fatherName || "",
    motherName: studentData.motherName || "",
    surname: studentData.surname || "",
    relationType: studentData.relationType || "",
    dob: studentData.dob || "",

    // ===========================
    // Course Details
    // ===========================
    instituteName: studentData.instituteName || "",
    course: studentData.courseName || "",
    courseType: studentData.courseType || "",
    courseCode: studentData.courseCode || "",
    courseId: studentData.courseId || "",

    duration: rawDuration || "",
coursePeriod: finalDuration || "",
    semesterNumber: Number(cert.semesterNumber),

    // ===========================
    // Subjects
    // ===========================
    subjects: studentData.subjects || "",
    selectedSubjectIds: studentData.selectedSubjectIds || "",

    // ===========================
    // Media
    // ===========================
    photoId: studentData.photoId || "",
    signatureId: studentData.signatureId || "",

    // ===========================
    // Franchise
    // ===========================
    franchiseEmail: studentData.franchiseEmail || "",
    logo: franchise.logo || "",
    ownerName:
        franchise.ownerName ||
        franchise.owner ||
        "",
    franchiseSignature: franchise.signature || "",
    city: franchise.city || "",

    // ===========================
    // Certificate Options
    // ===========================
    showFatherInCertificate:
        studentData.showFatherInCertificate,

    showMotherInCertificate:
        studentData.showMotherInCertificate,

    lastUpdated: new Date().toISOString()
}
          
      );

      
      // 8. Promote student
      await promoteSemesterStudent(studentData);

  alert("Semester Approved Successfully");

loadCertificates();

return;
  }
        

        // ✅ CERTIFICATE NO
        const certificateNo =
          `CERT-${Date.now()}`;

        // ✅ ISSUE DATE
    const issueDate =
  cert.issueDate ||
  new Date()
    .toLocaleDateString("en-GB")
    .replace(/\//g, "-");
        // ✅ VERIFY URL
        const verifyUrl =
          `https://www.bnmiindia.org/beauty-verification/${cert.studentId}`;

        // ✅ AUTO GRADE FROM MARKS
  // ✅ AUTO GRADE FROM PERCENTAGE
const marks = Number(
  cert.percentage ??
  cert.overallPercentage ??
  cert.marks ??
  0
);

let finalGrade = "F";

if (marks >= 85) finalGrade = "A+";
else if (marks >= 70) finalGrade = "A";
else if (marks >= 55) finalGrade = "B";
else if (marks >= 40) finalGrade = "C";


        // ✅ AUTO GENERATE COURSE DURATION
        let finalDuration = "";

        let rawDuration = "1 Year";

        try {

          // BEAUTY
          if (studentData.courseType === "beauty") {

            const res = await databases.listDocuments(
              DATABASE_ID,
              "beauty_courses_single",
              [
                Query.equal("courseName", studentData.courseName),
                Query.equal(
                  "franchiseEmail",
                  studentData.franchiseEmail
                )
              ]
            );

            if (res.documents.length > 0) {
              rawDuration = res.documents[0].duration;
            }

          }

          // SINGLE
          else if (studentData.courseType === "single") {

            const res = await databases.listDocuments(
              DATABASE_ID,
              "courses_single",
              [
                Query.equal("courseName", studentData.courseName),
                Query.equal(
                  "franchiseEmail",
                  studentData.franchiseEmail
                )
              ]
            );

            if (res.documents.length > 0) {
              rawDuration = res.documents[0].duration;
            }

          }

          // MULTIPLE
          else if (studentData.courseType === "multiple") {

            const res = await databases.listDocuments(
              DATABASE_ID,
              "franchise_multiple_courses",
              [
                Query.equal("courseName", studentData.courseName),
                Query.equal(
                  "franchiseEmail",
                  studentData.franchiseEmail
                )
              ]
            );

            if (res.documents.length > 0) {
              rawDuration = res.documents[0].duration;
            }

          }

        } catch (err) {

          console.log("DURATION ERROR:", err);

        }
        const today = new Date();

        const end = new Date(today);

        const start = new Date(today);

        const text =
          String(rawDuration).toLowerCase();

        // ✅ YEAR
        if (text.includes("year")) {

          const years =
            parseInt(text) || 1;

          start.setFullYear(
            start.getFullYear() - years
          );
        }

        // ✅ MONTH
        if (text.includes("month")) {

          const months =
            parseInt(text) || 1;

          start.setMonth(
            start.getMonth() - months
          );
        }

        // ✅ PERFECT RANGE
        start.setDate(start.getDate() + 1);

        const formatDate = (date) =>
          date.toLocaleDateString("en-GB", {
            day: "2-digit",
            month: "short",
            year: "numeric",
          });
        finalDuration =
          `${formatDate(start)} To ${formatDate(end)}`.trim();



        // ✅ UPDATE DB
// ==========================================
// CERTIFICATE APPROVAL DATA
// ==========================================

const fields = {
  status: "approved",

  ...approvalFields(
    cert,
    preference
  ),

  certificateNo,

  issueDate,

  verifyUrl,

  grade: finalGrade,

  studentName:
    studentData.studentName || "",

  fatherName:
    studentData.fatherName || "",

  motherName:
    studentData.motherName || "",

  course:
    studentData.courseName || "",

  duration: rawDuration,

  coursePeriod: finalDuration,

  instituteName:
    studentData.instituteName || "",

  photoId:
    studentData.photoId || "",

  signatureId:
    studentData.signatureId || "",

  franchiseSignature:
    franchiseData?.signature || "",

  franchiseName:
    franchiseData?.instituteName ||
    franchiseData?.franchiseName ||
    franchiseData?.centerName ||
    franchiseData?.name ||
    "",

  logo:
    franchiseData?.logo || "",

  city:
    franchiseData?.city || "",

  ownerName:
    franchiseData?.ownerName ||
    franchiseData?.owner ||
    franchiseData?.name ||
    "",

  courseType:
    studentData.courseType || "",

  franchiseEmail:
    studentData.franchiseEmail || "",

  dob:
    studentData.dob || "",

  relationType:
    studentData.relationType || "",

  surname:
    studentData.surname || "",

  courseId:
    studentData.courseId || "",

  courseCode:
    studentData.courseCode || "",

  subjects:
    studentData.subjects || "",

  selectedSubjectIds:
    studentData.selectedSubjectIds || "",

  semesterNumber:
    studentData.semesterNumber || null,

  showFatherInCertificate:
    studentData.showFatherInCertificate,

  showMotherInCertificate:
    studentData.showMotherInCertificate,
};

// ==========================================
// ONLINE EXAM CERTIFICATE APPROVAL
// ==========================================

// ==========================================
// ONLINE CERTIFICATE APPROVAL
// ==========================================

if (id.startsWith("onc")) {

  const decision = {

    certId: id,

    updated: cert.$updatedAt,

    fields,
  };

  const response = await staff(
    "decide",
    decision
  );

  // ========================================
  // CHECK MANUALLY CORRECTED MARKS
  // ========================================

  if (response.review) {

    const review = response.review;

    const confirmed = window.confirm(

      "MANUALLY UPDATED EXAMINATION MARKS\n\n" +

      `Original Marks: ${review.original}/100\n` +

      `Previous Marks: ${review.before}/100\n` +

      `Updated Marks: ${review.total}/100\n\n` +

      `Franchise User ID: ${review.by}\n\n` +

      `Updated On: ${new Date(
        review.at
      ).toLocaleString("en-IN")}\n\n` +

      `Reason: ${review.reason}\n\n` +

      "Do you approve this certificate with the revised marks?"
    );

    if (!confirmed) {
      return;
    }

    // ======================================
    // CONFIRM ADMIN APPROVAL
    // ======================================

    const approved = await staff(
      "decide",

      {
        ...decision,

        confirmChange: review.id,
      }
    );

    if (!approved.approved) {

      throw new Error(
        "The examination result has changed. Refresh and review the application again."
      );
    }

  } else if (!response.approved) {

    throw new Error(
      "Certificate approval could not be confirmed."
    );
  }

} else {

  // ========================================
  // EXISTING OFFLINE CERTIFICATE APPROVAL
  // ========================================

  await databases.updateDocument(
    DATABASE_ID,

    CERT_COLLECTION,

    id,

    fields
  );
}
alert("Certificate Approved");

loadCertificates();

      } catch (err) {

        console.log("FULL ERROR:", err);

        alert(
          err?.message ||
          JSON.stringify(err)
        );

      }
    };

const rejectCertificate = async (id) => {
  try {
    // ======================================
    // ONLINE CERTIFICATE REJECTION
    // ======================================

    if (id.startsWith("onc")) {
      const listed =
        certificates.find(
          (item) => item.$id === id
        );

      await staff("decide", {
        certId: id,

        updated:
          listed?.$updatedAt,

        reject: true,
      });

      await loadCertificates();

      return;
    }

    // ======================================
    // EXISTING CERTIFICATE REJECTION
    // ======================================

    await databases.updateDocument(
      DATABASE_ID,

      CERT_COLLECTION,

      id,

      {
        status: "rejected",
      }
    );

    await loadCertificates();
  } catch (error) {
    console.error(
      "REJECT ERROR:",
      error
    );

    alert(
      error?.message ||
        "Failed to reject certificate."
    );
  }
};

    const getPhoto = (photoId) => {
      return `${process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT}/storage/buckets/${BUCKET_ID}/files/${photoId}/view?project=${process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID}`;
    };



    return (

      <div className="min-h-screen bg-gray-100 p-4 md:p-6">

    {/* HEADER */}

<div className="mb-6">

  <h1 className="text-2xl md:text-3xl font-bold text-gray-800">
    Certificate Approval Panel
  </h1>

  <button
    onClick={loadCertificates}
    className="mt-4 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg transition"
  >
    🔄 Refresh Data
  </button>

  <p className="text-gray-500 text-sm mt-2">
    Manage and approve student certificates
  </p>
  {/* ======================================
    APPROVED MARKS CORRECTION REQUESTS
====================================== */}

<CorrectionPanel />

  {/* GLOBAL SEARCH */}

  <div className="mt-5 relative">

    <input
      type="text"
      placeholder="Search by student name or franchise..."
      value={search}
      onChange={(e) => {
        setPage(0);
        setSearch(e.target.value);
      }}
      className="w-full bg-white border border-gray-200 rounded-xl pl-12 pr-20 py-4 shadow-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition text-gray-800"
    />

    {/* SEARCH ICON */}

    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400">
      🔍
    </span>

    {/* CLEAR BUTTON */}

    {search && (
      <button
        type="button"
        onClick={() => {
          setSearch("");
          setPage(0);
        }}
        className="absolute right-4 top-1/2 -translate-y-1/2 text-sm font-medium text-red-500 hover:text-red-700 transition"
      >
        Clear
      </button>
    )}

  </div>

  {/* SEARCH INFORMATION */}

  {search.trim() && !loading && !loadError && (
    <div className="mt-3 bg-blue-50 border border-blue-100 rounded-lg px-4 py-3">

      <p className="text-sm text-blue-700">
        Search results for{" "}
        <span className="font-semibold">
          "{search.trim()}"
        </span>
      </p>

    </div>
  )}

</div>

   {/* LIST */}

<div className="flex flex-col gap-5">

  {/* LOADING */}

  {loading && (
    <div
      role="status"
      className="bg-white rounded-xl shadow-sm p-10 flex flex-col items-center justify-center gap-4"
    >

      <div className="w-10 h-10 border-4 border-blue-100 border-t-blue-600 rounded-full animate-spin" />

      <p className="text-gray-500 font-medium">
        {search.trim()
          ? "Searching all certificates..."
          : "Loading certificates..."}
      </p>

    </div>
  )}

  {/* ERROR */}

  {loadError && (
    <div
      role="alert"
      className="bg-red-50 border border-red-200 rounded-xl p-6 text-center"
    >

      <p className="text-red-600 font-medium">
        {loadError}
      </p>

      <button
        onClick={loadCertificates}
        className="mt-3 bg-red-600 text-white px-5 py-2 rounded-lg hover:bg-red-700 transition"
      >
        Try Again
      </button>

    </div>
  )}

  {/* NO RESULTS */}

  {!loading &&
    !loadError &&
    certificates.length === 0 && (

      <div className="bg-white rounded-xl shadow-sm p-10 text-center">

        <div className="text-5xl mb-4">
          🔍
        </div>

        <h3 className="text-lg font-semibold text-gray-700">
          No certificates found
        </h3>

        <p className="text-gray-400 text-sm mt-2">
          {search.trim()
            ? "Try searching with another student or franchise name."
            : "No certificates are available."}
        </p>

        {search.trim() && (
          <button
            onClick={() => {
              setSearch("");
              setPage(0);
            }}
            className="mt-5 bg-blue-600 hover:bg-blue-700 text-white px-5 py-2 rounded-lg transition"
          >
            Clear Search
          </button>
        )}

      </div>

    )}

  {/* CERTIFICATE RESULTS */}

  {certificates.map((c, index) => {

    const photoUrl = getPhoto(c.photoId);

              return (
                <div
                  key={c.$id}
                  className="bg-white rounded-xl shadow-sm hover:shadow-md transition p-4 md:p-6 flex flex-col lg:flex-row justify-between gap-5"
                >

                  {/* LEFT */}
                  <div className="flex-1 min-w-[250px]">

                    <div className="flex items-center gap-4 mb-3">
                      <img
                        src={photoUrl}
                        className="w-12 h-12 md:w-14 md:h-14 rounded-full object-cover border"
                      />
                      <div>
                        <h3 className="text-lg font-semibold text-gray-800">
                          {c.studentName}
                        </h3>

                        <p className="text-sm text-gray-500">
                          {c.course}
                        </p>

                        <p className="text-sm text-blue-600 font-medium">
                          Franchise: {c.franchiseName || "N/A"}
                        </p>
                      </div>
                    </div>

                    {/* INFO */}
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-2 text-sm text-gray-700">

                      <p><b>Marks:</b> {c.marks}</p>
                      <p><b>Grade:</b> {c.grade}</p>

                      <p>
                        <b>Status:</b>{" "}
                        {c.status === "pending" && (
                          <span className="text-yellow-600 font-semibold">
                            Pending
                          </span>
                        )}
                        {c.status === "approved" && (
                          <span className="text-green-600 font-semibold">
                            Approved
                          </span>
                        )}
                        {c.status === "rejected" && (
                          <span className="text-red-600 font-semibold">
                            Rejected
                          </span>
                        )}
                      </p>

                    </div>

                  </div>

                  {/* RIGHT */}
                  <div className="flex flex-wrap items-center gap-3">

                    {c.status === "pending" && (
                      <>
                        <ActionBtn
                          label="Approve"
                          color="green"
                          onClick={() => approveCertificate(c.$id, c)}
                        />

                        <ActionBtn
                          label="Reject"
                          color="red"
                          onClick={() => rejectCertificate(c.$id)}
                        />
                      </>
                    )}

                    {c.status === "approved" && (
                      <>
                        <ActionBtn
                          label="Certificate"
                          color="blue"
                          onClick={() => printCertificate(c)}
                        />

                        {c.courseType === "semester" ? (
    <div className="flex gap-2 flex-wrap">
  {(c.approvedSemesters || "")
    .split(",")
    .filter(Boolean)
    .map((sem) => (
      <ActionBtn
        key={sem}
        label={`Sem ${sem}`}
        color="purple"
        onClick={() => printMarksheet(c, Number(sem))}
      />
  ))}

    </div>
  ) : (
    <ActionBtn
      label="Marksheet"
      color="purple"
      onClick={() => printMarksheet(c)}
    />
  )}
                      </>
                    )}

                  </div>

                </div>
              )
            })}

        </div>
        <div className="flex justify-center gap-4 mt-8">

          <button
            disabled={loading || page === 0}
            onClick={() => setPage((p) => p - 1)}
            className="px-4 py-2 rounded bg-gray-300 disabled:opacity-50"
          >
            Previous
          </button>

          <span className="px-4 py-2">
            Page {page + 1}
          </span>

          <button
            disabled={loading || !hasMore}
            onClick={() => setPage((p) => p + 1)}
            className="px-4 py-2 rounded bg-blue-600 text-white disabled:opacity-50"
          >
            Next
          </button>

        </div>
      </div>

    )
  }

  function ActionBtn({ label, color, onClick }) {

    const colors = {
      blue: "from-blue-500 to-cyan-500",
      green: "from-green-500 to-emerald-500",
      red: "from-red-500 to-pink-500",
      purple: "from-purple-500 to-indigo-500",
    }

    return (
      <button
        onClick={onClick}
        className={`px-4 py-2 text-sm font-medium text-white rounded-lg bg-gradient-to-r ${colors[color]} shadow hover:scale-105 hover:shadow-lg transition`}
      >
        {label}
      </button>
    )
  }