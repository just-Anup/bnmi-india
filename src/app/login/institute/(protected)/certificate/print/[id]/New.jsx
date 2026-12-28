"use client";

import {
  enrollmentNumber
} from "@/lib/enrollment.mjs";

export const dynamic = "force-dynamic";

import { useEffect, useState, useRef } from "react";
import QRCode from "qrcode";
import {
  usePrintSource,
} from "@/lib/bnmi-designs/PrintSource";
import * as htmlToImage from "html-to-image";
import { useParams } from "next/navigation";
import { Query } from "appwrite";

const BUCKET_ID = "6986e8a4001925504f6b";

const DATABASE_ID =
  process.env.NEXT_PUBLIC_APPWRITE_DATABASE_ID;

const APPWRITE_ENDPOINT =
  process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT;

const PROJECT_ID =
  process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID;


// ======================================================
// CALCULATE COURSE PERIOD
// ======================================================

function calculateCoursePeriod(durationText) {
  if (!durationText) return "";

  const text = String(durationText).toLowerCase();

  const amount = parseInt(
    text.match(/\d+/)?.[0] || "1",
    10
  );

  const end = new Date();

  end.setHours(0, 0, 0, 0);

  const start = new Date(end);

  if (text.includes("day")) {
    start.setDate(start.getDate() - amount + 1);
  } else if (text.includes("month")) {
    start.setMonth(start.getMonth() - amount);
  } else if (text.includes("year")) {
    start.setFullYear(start.getFullYear() - amount);
  } else {
    return "";
  }

  const formatDate = (date) =>
    date.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });

  return `${formatDate(start)} To ${formatDate(end)}`;
}


// ======================================================
// CALCULATE GRADE
// ======================================================

function getGrade(percent) {
  const m = Number(percent);

  if (m >= 85) return "A+";
  if (m >= 70) return "A";
  if (m >= 55) return "B";
  if (m >= 40) return "C";
  if (m >= 35) return "D";

  return "F";
}


// ======================================================
// APPWRITE IMAGE URL
// ======================================================

function getImageUrl(fileId) {
  if (!fileId) return null;

  if (
    fileId.startsWith("https://") ||
    fileId.startsWith("http://") ||
    fileId.startsWith("data:")
  ) {
    return fileId;
  }

  return `${APPWRITE_ENDPOINT}/storage/buckets/${BUCKET_ID}/files/${fileId}/view?project=${PROJECT_ID}`;
}


// ======================================================
// MAIN CERTIFICATE COMPONENT
// ======================================================

export default function PrintCertificate({
  approvedRecord,
}) {

  const {
  databases,
  account,
} = usePrintSource();

  const { id } = useParams();

  const printRef = useRef(null);

  const [student, setStudent] = useState(null);

  const [percentage, setPercentage] = useState(0);

  const [certificateNo, setCertificateNo] =
    useState("");

  const [editMode, setEditMode] = useState(false);

  const [isAdmin, setIsAdmin] = useState(false);

  const [loadingUser, setLoadingUser] =
    useState(true);

  const [downloading, setDownloading] =
    useState(false);

  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");


  // ====================================================
  // LOAD CERTIFICATE
  // ====================================================

  useEffect(() => {
    if (!id || !approvedRecord) return;

    let active = true;

    const loadCertificate = async () => {
      try {
        setError("");

        // ==============================================
        // APPROVED CERTIFICATE
        // ==============================================

        const cert = approvedRecord;

        let studentData = null;

        // ==============================================
        // FETCH STUDENT ADMISSION INFORMATION
        // ==============================================

        const needStudentData =
          !cert.studentName ||
          !cert.fatherName ||
          !cert.motherName ||
          !cert.photoId ||
          !cert.signatureId ||
          !cert.relationType ||
          cert.showFatherInCertificate === undefined ||
          cert.showMotherInCertificate === undefined ||
          !cert.dob ||
          !cert.courseType ||
          !cert.subjects ||
          !cert.franchiseEmail ||
          !cert.instituteName ||
          !cert.course ||
          !cert.duration;

        if (needStudentData && cert.studentId) {
          studentData = await databases.getDocument(
            DATABASE_ID,
            "student_admissions",
            cert.studentId
          );
        }


        // ==============================================
        // FETCH FRANCHISE DETAILS
        // ==============================================

        let franchiseData = null;

        try {
          const franchiseEmail =
            cert.franchiseEmail ||
            studentData?.franchiseEmail;

          if (franchiseEmail) {
            const franchiseRes =
              await databases.listDocuments(
                DATABASE_ID,
                "franchise_approved",
                [
                  Query.equal(
                    "email",
                    franchiseEmail
                  ),

                  Query.limit(1),
                ]
              );

            if (franchiseRes.documents.length > 0) {
              franchiseData =
                franchiseRes.documents[0];
            }
          }
        } catch (err) {
          console.error("FRANCHISE ERROR:", err);
        }


        // ==============================================
        // ISSUE DATE
        // ==============================================

        let formattedIssueDate = "";

        if (cert.issueDate) {
          const rawDate = String(cert.issueDate);

          if (/^\d{2}-\d{2}-\d{4}$/.test(rawDate)) {
            formattedIssueDate = rawDate;

          } else if (
            /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
          ) {
            const [year, month, day] =
              rawDate.split("-");

            formattedIssueDate =
              `${day}-${month}-${year}`;

          } else {
            const date = new Date(rawDate);

            formattedIssueDate =
              Number.isNaN(date.getTime())
                ? rawDate
                : date
                    .toLocaleDateString("en-GB")
                    .replace(/\//g, "-");
          }
        }


        // ==============================================
        // VERIFICATION URL
        // ==============================================

        const verifyUrl =
          cert.verifyUrl ||
          `https://www.bnmiindia.org/beauty-verification/${cert.studentId}`;


        // ==============================================
        // GENERATE QR CODE
        // ==============================================

        let qrCodeImage = cert.qrCode || "";

        if (!qrCodeImage) {
          try {
            qrCodeImage = await QRCode.toDataURL(
              verifyUrl,
              {
                width: 500,
                margin: 2,

                errorCorrectionLevel: "M",

                color: {
                  dark: "#000000",
                  light: "#ffffff",
                },
              }
            );
          } catch (err) {
            console.error("QR ERROR:", err);
          }
        }


        // ==============================================
        // COURSE DURATION
        // ==============================================

        const duration =
          cert.duration ||
          studentData?.duration ||
          studentData?.courseDuration ||
          "";

        const coursePeriod =
          cert.coursePeriod ||
          studentData?.coursePeriod ||
          calculateCoursePeriod(duration) ||
          "";


        // ==============================================
        // FINAL CERTIFICATE DATA
        // ==============================================

        const finalData = {
          ...(studentData || {}),

          ...(cert || {}),

          studentId: cert.studentId,

          studentName:
            cert.studentName ||
            studentData?.studentName ||
            "",

          fatherName:
            cert.fatherName ||
            studentData?.fatherName ||
            "",

          motherName:
            cert.motherName ||
            studentData?.motherName ||
            "",

          relationType:
            cert.relationType ||
            studentData?.relationType ||
            "S/O",

          showFatherInCertificate:
            String(
              cert.showFatherInCertificate ??
                studentData?.showFatherInCertificate
            ).toLowerCase() === "true",

          showMotherInCertificate:
            String(
              cert.showMotherInCertificate ??
                studentData?.showMotherInCertificate
            ).toLowerCase() === "true",

          course:
            cert.course ||
            studentData?.courseName ||
            "",

          courseType:
            cert.courseType ||
            studentData?.courseType ||
            "",

          duration,

          coursePeriod,

          marks:
            cert.marks ??
            studentData?.marks ??
            "",

          grade:
            cert.grade ||
            "",

          instituteName:
            cert.instituteName ||
            studentData?.instituteName ||
            franchiseData?.instituteName ||
            "",

          city:
            franchiseData?.city ||
            cert.city ||
            studentData?.city ||
            "",

          qrCode: qrCodeImage,

          verifyUrl,

          enrollmentNumber: enrollmentNumber(cert.studentId),

          certificateNo:
            cert.certificateNo ||
            "",

          issueDate:
            formattedIssueDate ||
            "",

          // ============================================
          // FRANCHISE LOGO
          // ============================================

          logo:
            franchiseData?.logo ||
            cert.logo ||
            "",

          // ============================================
          // FRANCHISE OWNER
          // ============================================

          ownerName:
            cert.ownerName ||
            franchiseData?.ownerName ||
            franchiseData?.owner ||
            franchiseData?.name ||
            "",

          // ============================================
          // FRANCHISE SIGNATURE
          // ============================================

          franchiseSignature:
            franchiseData?.signature ||
            franchiseData?.franchiseSignature ||
            cert.franchiseSignature ||
            "",

          // ============================================
          // STUDENT PHOTO
          // ============================================

          photoId:
            cert.photoId ||
            studentData?.photoId ||
            "",

          // ============================================
          // STUDENT SIGNATURE
          // ============================================

          signatureId:
            cert.signatureId ||
            studentData?.signatureId ||
            "",
        };

        if (!active) return;

        setStudent(finalData);

        setCertificateNo(
          cert.certificateNo || ""
        );

        setPercentage(
          Number(finalData.marks) || 0
        );

      } catch (err) {
        console.error(
          "CERTIFICATE LOAD ERROR:",
          err
        );

        if (active) {
          setError(
            err.message ||
              "Unable to load certificate."
          );
        }
      }
    };

    loadCertificate();

    return () => {
      active = false;
    };
  }, [id, approvedRecord]);


  // ====================================================
  // CHECK ADMIN LOGIN
  // ====================================================

  useEffect(() => {
    const checkAdmin = async () => {
      try {
        const user = await account.get();

        setIsAdmin(
          user.email === "bnmiindia123@gmail.com"
        );

      } catch (err) {
        console.error("ADMIN CHECK ERROR:", err);

        setIsAdmin(false);

      } finally {
        setLoadingUser(false);
      }
    };

    checkAdmin();
  }, []);


  // ====================================================
  // FETCH PERCENTAGE
  // ====================================================

  useEffect(() => {
    if (!student?.studentId) return;

    let active = true;

    const fetchPercentage = async () => {
      const type = String(
        student.courseType || ""
      )
        .trim()
        .toLowerCase();

      if (type !== "multiple") {
        setPercentage(student.marks || 0);

        return;
      }

      try {
        const res =
          await databases.listDocuments(
            DATABASE_ID,
            "student_subject_results",
            [
              Query.equal(
                "studentId",
                student.studentId
              ),

              Query.limit(500),
            ]
          );

        if (!active) return;

        if (res.documents.length === 0) {
          setPercentage(student.marks || 0);

          return;
        }

        const total = res.documents.reduce(
          (sum, item) =>
            sum + Number(item.total || 0),
          0
        );

        const percent = (
          total / res.documents.length
        ).toFixed(2);

        setPercentage(percent);

      } catch (err) {
        console.error("PERCENTAGE ERROR:", err);

        if (active) {
          setPercentage(student.marks || 0);
        }
      }
    };

    fetchPercentage();

    return () => {
      active = false;
    };
  }, [
    student?.studentId,
    student?.courseType,
    student?.marks,
  ]);


  // ====================================================
  // ERROR SCREEN
  // ====================================================

  if (error) {
    return (
      <div className="p-10">
        <div className="rounded-xl bg-red-50 border border-red-200 p-5 text-red-700">
          {error}
        </div>
      </div>
    );
  }


  // ====================================================
  // LOADING SCREEN
  // ====================================================

  if (!student || loadingUser) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">

        <div className="text-center">

          <div className="mx-auto mb-4 h-12 w-12 animate-spin rounded-full border-4 border-blue-200 border-t-blue-600" />

          <p className="font-semibold text-gray-600">
            Loading certificate...
          </p>

        </div>

      </div>
    );
  }


  // ====================================================
  // HANDLE EDIT
  // ====================================================

  const handleChange = (field, value) => {
    setStudent((prev) => ({
      ...prev,
      [field]: value,
    }));
  };


  // ====================================================
  // SAVE CERTIFICATE
  // ====================================================

  const saveCertificate = async () => {
    if (!isAdmin || saving) return;

    try {
      setSaving(true);

      const marks = Number(student.marks);

      if (
        String(student.marks).trim() === "" ||
        !Number.isFinite(marks)
      ) {
        alert("Please enter valid marks.");

        return;
      }


      // ================================================
      // 1. UPDATE CERTIFICATE
      // ================================================

      await databases.updateDocument(
        DATABASE_ID,
        "certificates",
        id,
        {
          studentName: student.studentName,

          relationType: student.relationType,

          fatherName: student.fatherName,

          motherName: student.motherName,

          showFatherInCertificate:
            student.showFatherInCertificate,

          showMotherInCertificate:
            student.showMotherInCertificate,

          course: student.course,

          duration: student.duration,

          coursePeriod: student.coursePeriod,

          instituteName: student.instituteName,

          city: student.city,

          issueDate: student.issueDate,

          grade: student.grade,

          marks: marks,
        }
      );


      // ================================================
      // 2. UPDATE STUDENT ADMISSION
      // ================================================

      await databases.updateDocument(
        DATABASE_ID,
        "student_admissions",
        student.studentId,
        {
          studentName: student.studentName,

          relationType: student.relationType,

          fatherName: student.fatherName,

          motherName: student.motherName,

          showFatherInCertificate:
            student.showFatherInCertificate,

          showMotherInCertificate:
            student.showMotherInCertificate,

          courseName: student.course,

          duration: student.duration,

          coursePeriod: student.coursePeriod,

          instituteName: student.instituteName,
        }
      );


      // ================================================
      // 3. UPDATE EXAM RESULTS
      // ================================================

      const exam =
        await databases.listDocuments(
          DATABASE_ID,
          "exam_results",
          [
            Query.equal(
              "studentId",
              student.studentId
            ),

            Query.limit(500),
          ]
        );

      await Promise.all(
        exam.documents.map((doc) =>
          databases.updateDocument(
            DATABASE_ID,
            "exam_results",
            doc.$id,
            {
              studentName: student.studentName,

              relationType: student.relationType,

              fatherName: student.fatherName,

              motherName: student.motherName,

              courseName: student.course,

              duration: student.duration,

              coursePeriod: student.coursePeriod,

              instituteName: student.instituteName,
            }
          )
        )
      );


      // ================================================
      // 4. UPDATE SUBJECT RESULTS
      // ================================================

      const subject =
        await databases.listDocuments(
          DATABASE_ID,
          "student_subject_results",
          [
            Query.equal(
              "studentId",
              student.studentId
            ),

            Query.limit(500),
          ]
        );

      await Promise.all(
        subject.documents.map((doc) =>
          databases.updateDocument(
            DATABASE_ID,
            "student_subject_results",
            doc.$id,
            {
              studentName: student.studentName,

              fatherName: student.fatherName,

              motherName: student.motherName,

              course: student.course,

              instituteName: student.instituteName,
            }
          )
        )
      );

      alert("Updated Successfully");

      setEditMode(false);

    } catch (err) {
      console.error("SAVE ERROR:", err);

      alert(
        err.message ||
          "Unable to save certificate."
      );

    } finally {
      setSaving(false);
    }
  };


  // ====================================================
  // STUDENT PHOTO
  // ====================================================

  const photoUrl = getImageUrl(
    student.photoId
  );


  // ====================================================
  // STUDENT SIGNATURE
  // ====================================================

  const signatureUrl = getImageUrl(
    student.signatureId
  );


  // ====================================================
  // FRANCHISE SIGNATURE
  // ====================================================

  const franchiseSign =
    student.franchiseSignature || null;


  // ====================================================
  // CONVERT IMAGE TO BASE64
  // ====================================================

  const toBase64 = async (url) => {
    if (!url) return "";

    if (url.startsWith("data:")) {
      return url;
    }

    const res = await fetch(url);

    if (!res.ok) {
      throw new Error(
        `Image retrieval failed: ${res.status}`
      );
    }

    const blob = await res.blob();

    return new Promise((resolve, reject) => {
      const reader = new FileReader();

      reader.onloadend = () => {
        resolve(reader.result);
      };

      reader.onerror = () => {
        reject(
          new Error("Image conversion failed.")
        );
      };

      reader.readAsDataURL(blob);
    });
  };


  // ====================================================
  // DOWNLOAD CERTIFICATE
  // ====================================================

  const handleDownload = async () => {
    if (downloading) return;

    try {
      setDownloading(true);

      const node = printRef.current;

      if (!node) {
        throw new Error(
          "Certificate is not ready."
        );
      }

      const images = Array.from(
        node.querySelectorAll("img")
      );


      // ================================================
      // LOAD ALL IMAGES
      // ================================================

      for (const img of images) {
        const src = img.src;

        if (!src.startsWith("data:")) {
          try {
            const base64 = await toBase64(src);

            img.src = base64;

          } catch (err) {
            console.error(
              "IMAGE CONVERT ERROR:",
              err
            );
          }
        }
      }


      // ================================================
      // WAIT FOR FONTS AND IMAGES
      // ================================================

      await document.fonts.ready;

      await Promise.all(
        images.map((img) => img.decode())
      );


      // ================================================
      // GENERATE HIGH QUALITY PNG
      // ================================================

      const dataUrl = await htmlToImage.toPng(
        node,
        {
          quality: 1,

          pixelRatio: 3,

          cacheBust: true,

          width: 900,

          height: 1273,

          backgroundColor: "#ffffff",

          style: {
            transform: "scale(1)",

            transformOrigin: "top left",

            overflow: "hidden",

            margin: "0",

            padding: "0",
          },
        }
      );


      // ================================================
      // DOWNLOAD FILE
      // ================================================

      const link = document.createElement("a");

      const safeName = String(
        student.studentName || "Student"
      ).replace(/[\\/:*?"<>|]/g, "");

      link.download = `${safeName}_certificate.png`;

      link.href = dataUrl;

      document.body.appendChild(link);

      link.click();

      link.remove();

    } catch (err) {
      console.error("DOWNLOAD ERROR:", err);

      alert(
        "Download failed. Please check that all certificate images are loading correctly."
      );

    } finally {
      setDownloading(false);
    }
  };


  // ====================================================
  // FINAL MARKS AND GRADE
  // ====================================================

  const finalMarks =
    student.courseType === "multiple"
      ? percentage
      : student.marks;

  const grade = getGrade(
    parseFloat(finalMarks)
  );


  // ====================================================
  // EDIT FORM FIELDS
  // ====================================================

  const editFields = [
    {
      name: "studentName",
      label: "Student Name",
    },
    {
      name: "fatherName",
      label: "Father Name",
    },
    {
      name: "motherName",
      label: "Mother Name",
    },
    {
      name: "relationType",
      label: "Relation Type",
    },
    {
      name: "course",
      label: "Course Name",
    },
    {
      name: "duration",
      label: "Course Duration",
    },
    {
      name: "coursePeriod",
      label: "Course Period",
    },
    {
      name: "grade",
      label: "Grade",
    },
    {
      name: "marks",
      label: "Marks",
    },
    {
      name: "instituteName",
      label: "Institute Name",
    },
    {
      name: "city",
      label: "City",
    },
    {
      name: "issueDate",
      label: "Issue Date",
    },
  ];


  // ====================================================
  // PAGE UI
  // ====================================================

  return (
    <div className="min-h-screen bg-slate-100 p-4 md:p-8">

      {/* ============================================= */}
      {/* ACTION BUTTONS */}
      {/* ============================================= */}

      <div className="mx-auto mb-6 flex max-w-[900px] flex-wrap items-center gap-3 print:hidden">

        <button
          onClick={handleDownload}
          disabled={downloading}

          className="rounded-lg bg-green-600 px-6 py-3 font-semibold text-white shadow-sm transition-all duration-300 hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {downloading
            ? "Downloading..."
            : "Download Certificate"}
        </button>


        {/* ADMIN BUTTONS */}

        {isAdmin && (
          <>
            <button
              onClick={() =>
                setEditMode(!editMode)
              }

              className="rounded-lg bg-blue-600 px-6 py-3 font-semibold text-white shadow-sm transition-all duration-300 hover:bg-blue-700"
            >
              {editMode
                ? "Close Edit"
                : "Edit Certificate"}
            </button>

            {editMode && (
              <button
                onClick={saveCertificate}
                disabled={saving}

                className="rounded-lg bg-indigo-600 px-6 py-3 font-semibold text-white shadow-sm transition-all duration-300 hover:bg-indigo-700 disabled:opacity-50"
              >
                {saving
                  ? "Saving..."
                  : "Save Changes"}
              </button>
            )}
          </>
        )}

      </div>


      {/* ============================================= */}
      {/* ADMIN EDIT PANEL */}
      {/* ============================================= */}

      {editMode && isAdmin && (
        <div className="mx-auto mb-8 max-w-[900px] rounded-2xl bg-white p-6 shadow-lg print:hidden">

          <h2 className="mb-6 text-xl font-bold text-gray-800">
            Edit Certificate Details
          </h2>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">

            {editFields.map((field) => (
              <div key={field.name}>

                <label className="mb-2 block text-sm font-semibold text-gray-700">
                  {field.label}
                </label>

                <input
                  type="text"

                  value={
                    student[field.name] ?? ""
                  }

                  onChange={(e) =>
                    handleChange(
                      field.name,
                      e.target.value
                    )
                  }

                  placeholder={field.label}

                  className="w-full rounded-lg border border-gray-300 bg-white p-3 text-gray-900 outline-none focus:border-indigo-500"
                />

              </div>
            ))}

          </div>


          {/* PARENT VISIBILITY */}

          <div className="mt-6 flex flex-wrap gap-6">

            <label className="flex items-center gap-2 text-sm font-semibold">

              <input
                type="checkbox"

                checked={
                  student.showFatherInCertificate
                }

                onChange={(e) =>
                  handleChange(
                    "showFatherInCertificate",
                    e.target.checked
                  )
                }
              />

              Show Father Name

            </label>


            <label className="flex items-center gap-2 text-sm font-semibold">

              <input
                type="checkbox"

                checked={
                  student.showMotherInCertificate
                }

                onChange={(e) =>
                  handleChange(
                    "showMotherInCertificate",
                    e.target.checked
                  )
                }
              />

              Show Mother Name

            </label>

          </div>

        </div>
      )}


      {/* ============================================= */}
      {/* CERTIFICATE PREVIEW */}
      {/* ============================================= */}

      <div className="w-full overflow-x-auto pb-8">

        <div className="mx-auto w-[900px] bg-white shadow-xl">

          <CertificateFace
            printRef={printRef}

            student={student}

            photo={photoUrl}

            signature={signatureUrl}

            director={franchiseSign}

            number={certificateNo}

            grade={grade}

            marks={finalMarks}
          />

        </div>

      </div>

    </div>
  );
}


// ======================================================
// ======================================================
// NEW SINGLE CERTIFICATE DESIGN
// ALL ALIGNMENT CHANGES START HERE
// ======================================================
// ======================================================

function CertificateFace({
  printRef,
  student: s,
  photo,
  signature,
  director,
  number,
  grade,
  marks,
}) {

  // ====================================================
  // POSITION CONTROL
  // ====================================================

  const box = (
    left,
    top,
    width,
    height
  ) => ({
    position: "absolute",

    left,

    top,

    width,

    height,

    boxSizing: "border-box",
  });


  // ====================================================
  // AUTOMATIC TEXT RESIZING
  // ====================================================

  function line(
    text,
    x,
    y,
    w,
    h,
    size,
    weight = 700
  ) {
    return (
      <div
        style={{
          ...box(x, y, w, h),

          display: "flex",

          alignItems: "center",

          justifyContent: "center",

          whiteSpace: "nowrap",

          fontWeight: weight,

          fontSize: size,

          lineHeight: 1.1,

          textAlign: "center",

          color: "#000000",
        }}
      >

        <span
          style={{
            flex: "none",
          }}

          ref={(el) => {
            if (!el) return;

            el.style.fontSize = size + "px";

            const width =
              el.getBoundingClientRect().width;

            if (width > w) {
              el.style.fontSize =
                (size * (w - 1)) / width +
                "px";
            }
          }}
        >
          {text}
        </span>

      </div>
    );
  }


  // ====================================================
  // IMAGE POSITION CONTROL
  // ====================================================

  function picture(
    src,
    alt,
    x,
    y,
    w,
    h,
    style = {}
  ) {
    if (!src) return null;

    return (
      <img
        src={src}

        alt={alt}

        style={{
          ...box(x, y, w, h),

          display: "block",

          objectFit: "contain",

          backgroundColor: "white",

          ...style,
        }}
      />
    );
  }


  // ====================================================
  // STUDENT NAME WITH PARENT DETAILS
  // ====================================================

  const name = [
    s.studentName || s.name,

    s.showFatherInCertificate &&
      s.fatherName &&
      (s.relationType || "S/O") +
        " " +
        s.fatherName,

    s.showMotherInCertificate &&
      s.motherName &&
      "M/O " +
        s.motherName,

  ]
    .filter(Boolean)
    .join(" ");


  // ====================================================
  // RESULT FORMAT
  // EXAMPLE: B GRADE (69.00 %)
  // ====================================================

  const score = Number.parseFloat(marks);

  const result = Number.isFinite(score)
    ? `${grade} GRADE   (${score.toFixed(2)} %)`
    : "";


  // ====================================================
  // CERTIFICATE TEMPLATE
  // ====================================================

  return (
    <div
      ref={printRef}

      style={{
        position: "relative",

        width: 900,

        minWidth: 900,

        height: 1273,

        overflow: "hidden",

        color: "#000000",

        backgroundColor: "#ffffff",

        fontFamily:
          "Arial, Helvetica, sans-serif",
      }}
    >

      {/* ============================================= */}
      {/* 1. NEW CERTIFICATE BACKGROUND */}
      {/* ============================================= */}

      {picture(
        "/bnmi-designs/new/single-certificate.jpeg",

        "",

        0,      // LEFT
        0,      // TOP

        900,    // WIDTH
        1273,   // HEIGHT

        {
          objectFit: "fill",
        }
      )}


      {/* ============================================= */}
      {/* 2. FRANCHISE LOGO - TOP CENTER */}
      {/* ============================================= */}

      {picture(
        s.logo,

        "Institute logo",

        381,    // LEFT
        42,     // TOP

        138,    // WIDTH
        138,    // HEIGHT

        {
          borderRadius: "50%",

          border: "3px solid white",

          objectFit: "contain",

          backgroundColor: "#ffffff",
        }
      )}


      {/* ============================================= */}
      {/* 3. INSTITUTE NAME */}
      {/* ============================================= */}

      {line(
        s.instituteName?.toUpperCase(),

        76,     // LEFT
        190,    // TOP

        748,    // WIDTH
        31,     // HEIGHT

        23,     // FONT SIZE
        700     // FONT WEIGHT
      )}


      {/* ============================================= */}
      {/* 4. INSTITUTE CITY */}
      {/* ============================================= */}

      {line(
        s.city?.toUpperCase(),

        90,     // LEFT
        222,    // TOP

        720,    // WIDTH
        29,     // HEIGHT

        22,     // FONT SIZE
        700     // FONT WEIGHT
      )}


      {/* ============================================= */}
      {/* 5. STUDENT PHOTO */}
      {/* ============================================= */}

      {picture(
        photo,

        "Student photograph",

        384,    // LEFT
        352,    // TOP

        132,    // WIDTH
        145,    // HEIGHT

        {
          border: "2px solid black",

          objectFit: "cover",

          objectPosition: "center top",

          backgroundColor: "#ffffff",
        }
      )}


      {/* ============================================= */}
      {/* 6. STUDENT SIGNATURE */}
      {/* ============================================= */}

      {picture(
        signature,

        "Student signature",

        371,    // LEFT
        500,    // TOP

        158,    // WIDTH
        49,     // HEIGHT

        {
          border: "2px solid black",

          padding: 1,

          objectFit: "contain",

          backgroundColor: "#ffffff",
        }
      )}


      {/* ============================================= */}
      {/* 7. QR CODE */}
      {/* ============================================= */}

      {picture(
        s.qrCode,

        "Verification QR",

        651,    // LEFT
        385,    // TOP

        116,    // WIDTH
        116,    // HEIGHT

        {
          objectFit: "contain",

          backgroundColor: "#ffffff",
        }
      )}


      {/* ============================================= */}
      {/* 8. STUDENT NAME AND PARENT NAME */}
      {/* ============================================= */}

      {line(
        name,

        150,    // LEFT
        597,    // TOP

        592,    // WIDTH
        36,     // HEIGHT

        22,     // FONT SIZE
        700     // FONT WEIGHT
      )}


      {/* ============================================= */}
      {/* 9. GRADE AND PERCENTAGE */}
      {/* ============================================= */}

      {line(
        result,

        549,    // LEFT
        640,    // TOP

        198,    // WIDTH
        25,     // HEIGHT

        17,     // FONT SIZE
        700     // FONT WEIGHT
      )}


      {/* ============================================= */}
      {/* 10. COURSE NAME */}
      {/* ============================================= */}

      {line(
        s.course?.toUpperCase(),

        85,     // LEFT
        701,    // TOP

        730,    // WIDTH
        29,     // HEIGHT

        19,     // FONT SIZE
        700     // FONT WEIGHT
      )}


      {/* ============================================= */}
      {/* 11. COURSE DURATION */}
      {/* ============================================= */}

      {line(
        "(COURSE DURATION: " +
          (s.duration || "N/A") +
          ")",

        110,    // LEFT
        730,    // TOP

        680,    // WIDTH
        17,     // HEIGHT

        12,     // FONT SIZE
        500     // FONT WEIGHT
      )}


      {/* ============================================= */}
      {/* 12. COURSE PERIOD */}
      {/* ============================================= */}

      {line(
        "(COURSE PERIOD: " +
          (s.coursePeriod || "N/A") +
          ")",

        110,    // LEFT
        749,    // TOP

        680,    // WIDTH
        17,     // HEIGHT

        12,     // FONT SIZE
        500     // FONT WEIGHT
      )}


      {/* ============================================= */}
      {/* 13. FRANCHISE DIRECTOR SIGNATURE */}
      {/* ============================================= */}

      {picture(
        director,

        "Institute director signature",

        108,    // LEFT
        1050,   // TOP

        164,    // WIDTH
        57,     // HEIGHT

        {
          objectFit: "contain",

          backgroundColor: "#ffffff",
        }
      )}


      {/* ============================================= */}
      {/* 14. FRANCHISE OWNER NAME */}
      {/* ============================================= */}

      {line(
        s.ownerName?.toUpperCase(),

        70,     // LEFT
        1133,   // TOP

        240,    // WIDTH
        21,     // HEIGHT

        13,     // FONT SIZE
        700     // FONT WEIGHT
      )}

{/* ====================================== */}
{/* ENROLLMENT NUMBER */}
{/* ====================================== */}

{s.enrollmentNumber && line(

  "Enrollment No. " + s.enrollmentNumber,

  306, // LEFT

  1035, // TOP

  288, // WIDTH

  21, // HEIGHT

  12 // FONT SIZE

)}


      {/* ============================================= */}
      {/* 15. CERTIFICATE NUMBER */}
      {/* ============================================= */}

      {line(
        "Certificate No : " +
          (number || s.certificateNo || ""),

        311,    // LEFT
        1057,   // TOP

        278,    // WIDTH
        22,     // HEIGHT

        15,     // FONT SIZE
        700     // FONT WEIGHT
      )}


      {/* ============================================= */}
      {/* 16. CERTIFICATE ISSUE DATE */}
      {/* ============================================= */}

      {line(
        "Date Of Issue : " +
          (s.issueDate || "N/A"),

        311,    // LEFT
        1080,   // TOP

        278,    // WIDTH
        22,     // HEIGHT

        15,     // FONT SIZE
        700     // FONT WEIGHT
      )}

    </div>
  );
}