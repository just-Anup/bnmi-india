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
import { Query } from "appwrite";
import { useParams } from "next/navigation";

const BUCKET_ID = "6986e8a4001925504f6b";

const DATABASE_ID =
  process.env.NEXT_PUBLIC_APPWRITE_DATABASE_ID;

// ============================================
// IMAGE CONVERSION - DOWNLOAD FIX
// ============================================

async function imageToDataURL(source, label = "Image") {
  if (!source) {
    throw new Error(`${label}: missing image URL.`);
  }

  if (source.startsWith("data:image/")) {
    return source;
  }

  const url = new URL(source, window.location.href);

  if (!["http:", "https:", "blob:"].includes(url.protocol)) {
    throw new Error(`${label}: unsupported image URL.`);
  }

  const readImage = async (requestUrl) => {
    const controller = new AbortController();

    const timeout = setTimeout(
      () => controller.abort(),
      15000
    );

    try {
      const response = await fetch(requestUrl, {
        signal: controller.signal,
        credentials: "same-origin",
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const blob = await response.blob();

      if (!blob.size || !blob.type.startsWith("image/")) {
        throw new Error("Response is not a valid image");
      }

      return await new Promise((resolve, reject) => {
        const reader = new FileReader();

        reader.onload = () => resolve(reader.result);

        reader.onerror = () =>
          reject(new Error("Image conversion failed"));

        reader.onabort = () =>
          reject(new Error("Image conversion aborted"));

        reader.readAsDataURL(blob);
      });
    } finally {
      clearTimeout(timeout);
    }
  };

  // Try direct image retrieval first
  try {
    return await readImage(url.href);
  } catch (directError) {
    if (
      url.origin === window.location.origin ||
      url.protocol === "blob:"
    ) {
      throw new Error(`${label}: ${directError.message}`);
    }

    // Use proxy only if direct retrieval fails
    try {
      return await readImage(
        `/api/logo-proxy?url=${encodeURIComponent(url.href)}`
      );
    } catch (proxyError) {
      throw new Error(
        `${label}: direct fetch failed (${directError.message}); ` +
        `logo proxy failed (${proxyError.message}). ` +
        `Check the image URL, CORS and /api/logo-proxy.`
      );
    }
  }
}

// ============================================
// WAIT FOR IMAGE LOADING
// ============================================

async function waitForExportImage(img, label = "Image") {
  let timeout;

  try {
    const loaded = img.decode
      ? img.decode()
      : new Promise((resolve, reject) => {
          if (img.complete) {
            img.naturalWidth
              ? resolve()
              : reject(new Error("Image failed to load"));
            return;
          }

          img.addEventListener("load", resolve, {
            once: true,
          });

          img.addEventListener("error", reject, {
            once: true,
          });
        });

    await Promise.race([
      loaded,
      new Promise((_, reject) => {
        timeout = setTimeout(
          () => reject(new Error("Image load timed out")),
          15000
        );
      }),
    ]);

    if (!img.naturalWidth) {
      throw new Error("Empty image");
    }
  } catch {
    throw new Error(`${label}: image could not be decoded.`);
  } finally {
    clearTimeout(timeout);
  }
}

// ============================================
// SAVE PNG FILE
// ============================================

function saveExportBlob(blob, filename) {
  if (!blob || !blob.size) {
    throw new Error("PNG generation returned an empty file.");
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = filename;

  document.body.appendChild(link);

  try {
    link.click();
  } finally {
    link.remove();

    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 30000);
  }
}

function safeExportName(name) {
  return (
    (name || "student")
      .replace(/[<>:"/\\|?*\x00-\x1F]/g, "_")
      .trim() || "student"
  );
}

// ============================================
// MAIN CERTIFICATE COMPONENT
// ============================================

export default function PrintCertificate({ approvedRecord }) {
  const {
  databases,
  account,
} = usePrintSource();

  const { id } = useParams();

  const [student, setStudent] = useState(null);
  const [certificateNo, setCertificateNo] = useState("");
  const [percentage, setPercentage] = useState(0);
  const [editMode, setEditMode] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loadingUser, setLoadingUser] = useState(true);

  // NEW: Download loading state
  const [isDownloading, setIsDownloading] = useState(false);

  const printRef = useRef();

  // ============================================
  // LOAD CERTIFICATE
  // ============================================

  useEffect(() => {
    if (!id) return;

    const loadCertificate = async () => {
      try {
        // CERTIFICATE
        const cert = approvedRecord;

        // STUDENT
        let studentData = null;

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
          !cert.surname;

        if (needStudentData) {
          studentData = await databases.getDocument(
            DATABASE_ID,
            "student_admissions",
            cert.studentId
          );
        }

        // FRANCHISE - ALWAYS FETCH LATEST DATA
        let franchiseData = null;

        try {
          let franchiseEmail =
            cert.franchiseEmail ||
            studentData?.franchiseEmail;

          if (!franchiseEmail && cert.studentId) {
            studentData = await databases.getDocument(
              DATABASE_ID,
              "student_admissions",
              cert.studentId
            );

            franchiseEmail = studentData?.franchiseEmail;
          }

          if (franchiseEmail) {
            const franchiseRes =
              await databases.listDocuments(
                DATABASE_ID,
                "franchise_approved",
                [
                  Query.equal("email", franchiseEmail),
                  Query.limit(1),
                ]
              );

            if (franchiseRes.documents.length > 0) {
              franchiseData = franchiseRes.documents[0];
            }
          }
        } catch (err) {
          console.error("FRANCHISE FETCH ERROR:", err);
        }

        // ISSUE DATE
        let formattedIssueDate = "";

        if (cert.issueDate) {
          if (
            cert.issueDate.includes("-") &&
            cert.issueDate.length <= 10
          ) {
            formattedIssueDate = cert.issueDate;
          } else {
            formattedIssueDate = new Date(cert.issueDate)
              .toLocaleDateString("en-GB")
              .replace(/\//g, "-");
          }
        }

        // VERIFY URL
        const verifyUrl =
          cert.verifyUrl ||
          `https://www.bnmiindia.org/beauty-verification/${cert.studentId}`;

        // QR CODE
        let qrCodeImage = cert.qrCode || "";

        if (!qrCodeImage) {
          try {
            qrCodeImage = await QRCode.toDataURL(
              verifyUrl
            );
          } catch (err) {
            console.log("QR ERROR:", err);
          }
        }

        // FINAL DATA
        const finalData = {
          ...(studentData || {}),
          ...(cert || {}),

          studentId: cert.studentId,

          studentName:
            studentData?.studentName ||
            cert.studentName ||
            "",

          fatherName:
            studentData?.fatherName ||
            cert.fatherName ||
            "",

          motherName:
            studentData?.motherName ||
            cert.motherName ||
            "",

          surname:
            cert.surname ||
            studentData?.surname ||
            "",

          relationType:
            studentData?.relationType ||
            cert.relationType ||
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

          duration:
            cert.duration ||
            studentData?.duration ||
            "",

          coursePeriod:
            cert.coursePeriod ||
            studentData?.coursePeriod ||
            "",

          marks: cert.marks ?? "",

          grade: cert.grade || "",

          dob:
            cert.dob ||
            studentData?.dob ||
            "",

          instituteName:
            cert.instituteName ||
            studentData?.instituteName ||
            "",

            enrollmentNumber: enrollmentNumber(cert.studentId),

          certificateNo:
            cert.certificateNo || "",

          issueDate: formattedIssueDate,

          logo:
            franchiseData?.logo ||
            cert.logo ||
            "",

          ownerName:
            franchiseData?.ownerName ||
            franchiseData?.owner ||
            franchiseData?.name ||
            cert.ownerName ||
            "",

          franchiseSignature:
            franchiseData?.signature ||
            cert.franchiseSignature ||
            "",

          city:
            franchiseData?.city ||
            franchiseData?.address ||
            cert.city ||
            "",

          photoId:
            studentData?.photoId ||
            cert.photoId ||
            "",

          signatureId:
            studentData?.signatureId ||
            cert.signatureId ||
            "",

          qrCode: qrCodeImage,

          verifyUrl,
        };

        setStudent(finalData);

        setCertificateNo(
          cert.certificateNo || ""
        );
      } catch (err) {
        console.log(err);
      }
    };

    loadCertificate();
  }, [id]);

  // ============================================
  // FETCH MARKS
  // ============================================

  useEffect(() => {
    const fetchMarks = async () => {
      try {
        if (!student?.studentId) return;

        const res = await databases.listDocuments(
          process.env.NEXT_PUBLIC_APPWRITE_DATABASE_ID,
          "student_subject_results",
          [
            Query.equal(
              "studentId",
              student.studentId
            ),
          ]
        );

        if (res.documents.length === 0) {
          setPercentage(0);
          return;
        }

        const total = res.documents.reduce(
          (sum, m) =>
            sum + Number(m.total || 0),
          0
        );

        const percent = (
          (total / (res.documents.length * 100)) *
          100
        ).toFixed(2);

        console.log("CERT PERCENT:", percent);

        setPercentage(percent);
      } catch (err) {
        console.log("PERCENT ERROR:", err);
      }
    };

    fetchMarks();
  }, [student]);

  // ============================================
  // ADMIN CHECK
  // ============================================

  useEffect(() => {
    const checkAdmin = async () => {
      try {
        const user = await account.get();

        if (user.email === "bnmiindia123@gmail.com") {
          setIsAdmin(true);
        }
      } catch (err) {
        console.log(err);
      } finally {
        setLoadingUser(false);
      }
    };

    checkAdmin();
  }, []);

  // ============================================
  // SAVE CERTIFICATE
  // ============================================

  const saveCertificate = async () => {
    try {
      // 1. UPDATE CERTIFICATE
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
        }
      );

      // 2. UPDATE STUDENT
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

      // 3. UPDATE EXAM RESULT
      const exam = await databases.listDocuments(
        DATABASE_ID,
        "exam_results",
        [
          Query.equal(
            "studentId",
            student.studentId
          ),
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

      // 4. UPDATE SUBJECT RESULT
      const subject = await databases.listDocuments(
        DATABASE_ID,
        "student_subject_results",
        [
          Query.equal(
            "studentId",
            student.studentId
          ),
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
    } catch (err) {
      console.log(err);
      alert(err.message);
    }
  };

  if (!student) {
    return (
      <p className="p-10">
        Loading certificate...
      </p>
    );
  }

  const handleChange = (field, value) => {
    setStudent((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  // PHOTO
  const photoUrl = student.photoId
    ? `${process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT}/storage/buckets/${BUCKET_ID}/files/${student.photoId}/view?project=${process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID}`
    : null;

  // SIGNATURE
  const signatureUrl = student.signatureId
    ? `${process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT}/storage/buckets/${BUCKET_ID}/files/${student.signatureId}/view?project=${process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID}`
    : null;

  const franchiseSign =
    student.franchiseSignature ||
    student.signature ||
    null;

  // ============================================
  // UPDATED CERTIFICATE DOWNLOAD FUNCTION
  // ============================================

  const handleDownload = async () => {
    if (isDownloading) return;

    const node = printRef.current;

    if (!node) {
      alert(
        "Certificate not found. Please refresh the page."
      );
      return;
    }

    setIsDownloading(true);

    const replaced = [];

    try {
      // Wait for fonts
      if (document.fonts?.ready) {
        await document.fonts.ready;
      }

      // Get every image inside certificate
      const images = Array.from(
        node.querySelectorAll("img")
      );

      // Convert images before PNG generation
      const prepared = await Promise.all(
        images.map(async (img, index) => {
          const original = img.getAttribute("src");

          const label =
            img.alt ||
            `Certificate image ${index + 1}`;

          const data = await imageToDataURL(
            img.currentSrc || img.src,
            label
          );

          return {
            img,
            original,
            data,
            label,
          };
        })
      );

      // Temporarily replace image URLs
      for (const item of prepared) {
        if (item.original !== item.data) {
          replaced.push(item);
          item.img.src = item.data;
        }
      }

      // Wait for every image to decode
      await Promise.all(
        prepared.map(({ img, label }) =>
          waitForExportImage(img, label)
        )
      );

      // Generate high-quality PNG
      const blob = await htmlToImage.toBlob(node, {
        pixelRatio: 3,
        cacheBust: false,

        width: node.scrollWidth,
        height: node.scrollHeight,

        style: {
          transform: "scale(1)",
          transformOrigin: "top left",
          overflow: "visible",
        },
      });

      // Download certificate
      saveExportBlob(
        blob,
        `${safeExportName(student.studentName)}_certificate.png`
      );
    } catch (err) {
      console.error(
        "CERTIFICATE DOWNLOAD ERROR:",
        err
      );

      alert(
        err?.message ||
          "Certificate download failed. Check the browser console."
      );
    } finally {
      // Restore original image URLs
      for (const {
        img,
        original,
        data,
      } of replaced) {
        if (img.getAttribute("src") === data) {
          if (original === null) {
            img.removeAttribute("src");
          } else {
            img.setAttribute("src", original);
          }
        }
      }

      setIsDownloading(false);
    }
  };

  const printPage = () => window.print();

  // ============================================
  // GRADE CALCULATION
  // ============================================

  const getGrade = (percent) => {
    const p = Number(percent);

    if (p >= 85) return "A+";
    if (p >= 70) return "A";
    if (p >= 55) return "B";
    if (p >= 40) return "C";

    return "F";
  };

  const grade = getGrade(percentage);

  // ============================================
  // CERTIFICATE UI
  // ============================================

  return (
    <div className="p-10">

      {/* DOWNLOAD BUTTON */}
      <button
        onClick={handleDownload}
        type="button"
        disabled={isDownloading}
        className="bg-green-600 text-white px-6 py-2 mb-6 ml-4"
      >
        {isDownloading
          ? "Preparing PNG..."
          : "Download Certificate"}
      </button>

      {/* EDIT BUTTON */}
      {isAdmin && (
        <div className="mb-6 flex gap-4">

          <button
            onClick={() =>
              setEditMode(!editMode)
            }
            className="bg-blue-600 text-white px-5 py-2 rounded"
          >
            {editMode
              ? "Close Edit"
              : "Edit Certificate"}
          </button>

          <button
            onClick={saveCertificate}
            className="bg-green-600 text-white px-5 py-2 rounded"
          >
            Save Changes
          </button>

        </div>
      )}

      {/* EDIT PANEL */}
      {editMode && isAdmin && (
        <div className="bg-white shadow-lg rounded-xl p-6 mb-8 grid grid-cols-2 gap-4">

          <input
            type="text"
            value={student.studentName || ""}
            onChange={(e) =>
              handleChange(
                "studentName",
                e.target.value
              )
            }
            placeholder="Student Name"
            className="border p-3 rounded"
          />

          <select
            value={student.relationType || "S/O"}
            onChange={(e) =>
              handleChange(
                "relationType",
                e.target.value
              )
            }
            className="border p-3 rounded"
          >
            <option value="S/O">S/O</option>
            <option value="D/O">D/O</option>
            <option value="W/O">W/O</option>
          </select>

          <input
            type="text"
            value={student.fatherName || ""}
            onChange={(e) =>
              handleChange(
                "fatherName",
                e.target.value
              )
            }
            placeholder="Father Name"
            className="border p-3 rounded"
          />

          <input
            type="text"
            value={student.motherName || ""}
            onChange={(e) =>
              handleChange(
                "motherName",
                e.target.value
              )
            }
            placeholder="Mother Name"
            className="border p-3 rounded"
          />

          <input
            type="text"
            value={student.course || ""}
            onChange={(e) =>
              handleChange(
                "course",
                e.target.value
              )
            }
            placeholder="Course Name"
            className="border p-3 rounded"
          />

          <input
            type="text"
            value={student.duration || ""}
            onChange={(e) =>
              handleChange(
                "duration",
                e.target.value
              )
            }
            placeholder="Course Period"
            className="border p-3 rounded"
          />

          <input
            type="text"
            value={student.coursePeriod || ""}
            onChange={(e) =>
              handleChange(
                "coursePeriod",
                e.target.value
              )
            }
            placeholder="Course Duration"
            className="border p-3 rounded"
          />

          <input
            type="text"
            value={student.grade || ""}
            onChange={(e) =>
              handleChange(
                "grade",
                e.target.value
              )
            }
            placeholder="Grade"
            className="border p-3 rounded"
          />

          <input
            type="number"
            value={student.marks ?? ""}
            onChange={(e) =>
              handleChange(
                "marks",
                Number(e.target.value)
              )
            }
          />

          <input
            type="text"
            value={student.instituteName || ""}
            onChange={(e) =>
              handleChange(
                "instituteName",
                e.target.value
              )
            }
            placeholder="Institute Name"
            className="border p-3 rounded"
          />

          <input
            type="text"
            value={student.city || ""}
            onChange={(e) =>
              handleChange(
                "city",
                e.target.value
              )
            }
            placeholder="City"
            className="border p-3 rounded"
          />

          <input
            type="text"
            value={student.issueDate || ""}
            onChange={(e) =>
              handleChange(
                "issueDate",
                e.target.value
              )
            }
            placeholder="Issue Date"
            className="border p-3 rounded"
          />

        </div>
      )}

      {/* CERTIFICATE TEMPLATE */}
      <div
        ref={printRef}
        style={{
          width: "900px",
          height: "1200px",
          position: "relative",
          overflow: "visible",
        }}
      >

        {/* TEMPLATE */}
        <img
          src="/certificate.png"
          alt="Certificate template"
          className="absolute w-full h-full"
        />

        {/* LOGO */}
        {student.logo && (
          <div className="absolute top-[10px] left-[410px] w-[135px] h-[135px] overflow-hidden bg-white rounded-full border-4 border-white flex items-center justify-center shadow-md">
            <img
              src={student.logo}
              alt="Institute logo"
              className="w-full h-full object-cover rounded-full"
            />
          </div>
        )}

        {/* PHOTO */}
        <div className="absolute top-[360px] left-[380px] w-[160px] h-[175px] overflow-hidden bg-white">
          {photoUrl && (
            <img
              src={photoUrl}
              alt="Student photo"
              className="w-full h-full "
            />
          )}
        </div>

        {/* NAME */}
        <div className="absolute top-[650px] left-[10px] w-full text-center">

          <div className="text-3xl font-bold flex items-center justify-center gap-3 flex-wrap">

            {/* STUDENT NAME */}
            <span>
              {student.studentName ||
                student.name ||
                ""}
            </span>

            {/* FATHER NAME */}
            {String(
              student.showFatherInCertificate
            ).toLowerCase() === "true" && (
              <span className="text-3xl font-semibold">
                {student.relationType}{" "}
                {student.fatherName}
              </span>
            )}

            {/* MOTHER NAME */}
            {String(
              student.showMotherInCertificate
            ).toLowerCase() === "true" && (
              <span className="text-3xl font-semibold">
                {student.relationType}{" "}
                {student.motherName}
              </span>
            )}

          </div>
        </div>

        {/* COURSE */}
        <div className="absolute top-[827px] left-0 w-full px-16">
          <div
            className="text-center font-bold text-[18px] leading-tight"
            style={{
              wordBreak: "break-word",
              overflowWrap: "break-word",
              whiteSpace: "normal",
            }}
          >
            {student.course || "N/A"}
          </div>
        </div>

        {/* COURSE PERIOD */}
        <div className="absolute top-[848px] left-0 w-full text-center font-semibold">
          Course Period: {student.duration || "N/A"}
        </div>

        {/* COURSE DURATION */}
        <div className="absolute top-[870px] left-0 w-full text-center font-semibold">
          Course Duration:{" "}
          {student.coursePeriod || "N/A"}
        </div>

        {/* GRADE */}
        <div className="absolute top-[770px] left-[535px] font-bold text-2xl">
          {grade}
        </div>

        {/* MARKS */}
        <div className="absolute top-[770px] left-[660px] font-bold text-2xl">
          {percentage} %
        </div>

        {/* QR CODE */}
        {student.qrCode && (
          <img
            src={student.qrCode}
            alt="Verification QR code"
            className="absolute top-[300px] right-[100px] w-[120px]"
          />
        )}

      {/* CERTIFICATE DETAILS */}

<div className="absolute bottom-[100px] left-[340px] font-semibold">

  {/* ENROLLMENT NUMBER */}

  {student.enrollmentNumber && (

    <div className="text-[13px] whitespace-nowrap">

      Enrollment No. {student.enrollmentNumber}

    </div>

  )}

  {/* CERTIFICATE NUMBER */}

  <div>

    Certificate No : {certificateNo}

  </div>

  {/* ISSUE DATE */}

  <div className="mt-1">

    Date Of Issue : {student.issueDate || "N/A"}

  </div>

</div>

        {/* ATC */}
        <div
          className="absolute bottom-[445px] left-[75px] w-[750px] text-center font-bold text-red-700"
          style={{
            fontSize: "25px",
            lineHeight: "32px",
            wordBreak: "break-word",
            overflowWrap: "break-word",
            whiteSpace: "normal",
          }}
        >
          ATC: {student.instituteName} |{" "}
          {[student.city]
            .filter(Boolean)
            .join(", ")}
        </div>

        {/* SIGNATURE */}
        <div className="absolute top-[535px] left-[390px] w-[140px] h-[60px] bg-white flex items-center justify-center overflow-hidden">

          {signatureUrl && (
            <img
              src={signatureUrl}
              alt="Student signature"
              className="max-w-full max-h-full object-contain"
            />
          )}

        </div>

        {/* FRANCHISE SIGNATURE */}
        {franchiseSign && (
          <img
            src={franchiseSign}
            alt="Franchise signature"
            className="absolute bottom-[100px] left-[100px] w-[100px]"
          />
        )}

        {/* OWNER NAME */}
        {student.ownerName && (
          <div className="absolute bottom-[60px] left-[80px] text-sm text-center">

            <div className="font-semibold">
              {student.ownerName}
            </div>

            <div className="text-xs text-gray-600">
              Controller Of Examination
            </div>

          </div>
        )}

      </div>
    </div>
  );
}