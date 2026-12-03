"use client";

import { useEffect, useState, useRef } from "react";
import { databases, account } from "@/lib/appwrite";
import { Query } from "appwrite";
import html2canvas from "html2canvas";
import { useParams } from "next/navigation";
import QRCode from "qrcode";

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
  const details = await response.json().catch(() => null);

  console.error("IMAGE FETCH FAILED:", {
    label,
    status: response.status,
    details,
  });

  throw new Error(
    `HTTP ${response.status}: ` +
    (details?.error || "Image retrieval failed") +
    (details?.hostname ? ` | Host: ${details.hostname}` : "") +
    (details?.path ? ` | Path: ${details.path}` : "")
  );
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

  // First try direct image retrieval
  try {
    return await readImage(url.href);
  } catch (directError) {
    if (
      url.origin === window.location.origin ||
      url.protocol === "blob:"
    ) {
      throw new Error(`${label}: ${directError.message}`);
    }

    // Use existing proxy only as fallback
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
// MAIN MARKSHEET COMPONENT
// ============================================

export default function PrintMarksheetMultiple() {
  const { id } = useParams();

  const [student, setStudent] = useState(null);
  const [marksArray, setMarksArray] = useState([]);
  const [qrCode, setQrCode] = useState("");
  const [courseData, setCourseData] = useState(null);

  const [editingSubjects, setEditingSubjects] =
    useState(false);

  const [savingSubjects, setSavingSubjects] =
    useState(false);

  const [isAdmin, setIsAdmin] = useState(false);
  const [loadingUser, setLoadingUser] = useState(true);

  // NEW: Download loading state
  const [isDownloading, setIsDownloading] =
    useState(false);

  const printRef = useRef(null);

  // ============================================
  // FETCH MULTIPLE SUBJECT DATA
  // ============================================

  const fetchMarks = async (studentId) => {
    try {
      const res = await databases.listDocuments(
        DATABASE_ID,
        "student_subject_results",
        [Query.equal("studentId", studentId)]
      );

      const docs = [...res.documents].sort(
        (a, b) =>
          new Date(a.$createdAt) -
          new Date(b.$createdAt)
      );

      const finalMarks = docs.map((m) => ({
        $id: m.$id,
        subject: m.subject,
        objective: Number(m.objective || 0),
        practical: Number(m.practical || 0),
        total: Number(m.total || 0),
      }));

      setMarksArray(finalMarks);
    } catch (err) {
      console.log("FETCH ERROR:", err);
    }
  };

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
        console.log("ADMIN CHECK ERROR:", err);
      } finally {
        setLoadingUser(false);
      }
    };

    checkAdmin();
  }, []);

  // ============================================
  // UPDATE SUBJECT NAME IN UI
  // ============================================

  const updateSubjectName = (index, value) => {
    setMarksArray((prev) => {
      const updated = [...prev];

      updated[index] = {
        ...updated[index],
        subject: value,
      };

      return updated;
    });
  };

  // ============================================
  // SAVE SUBJECT CHANGES
  // ============================================

  const saveSubjectChanges = async () => {
    if (!isAdmin) {
      alert("Only admin can edit subjects.");
      return;
    }

    if (savingSubjects) return;

    try {
      setSavingSubjects(true);

      if (!marksArray.length) {
        alert("No subjects found.");
        return;
      }

      const hasEmptySubject = marksArray.some(
        (m) => !m.subject?.trim()
      );

      if (hasEmptySubject) {
        alert("Subject name cannot be empty.");
        return;
      }

      for (const mark of marksArray) {
        if (!mark.$id) {
          console.log(
            "Missing document ID for:",
            mark.subject
          );
          continue;
        }

        await databases.updateDocument(
          DATABASE_ID,
          "student_subject_results",
          mark.$id,
          {
            subject: mark.subject.trim(),
          }
        );
      }

      if (student?.studentId) {
        const resultRes =
          await databases.listDocuments(
            DATABASE_ID,
            "exam_results",
            [
              Query.equal(
                "studentId",
                student.studentId
              ),
              Query.limit(1),
            ]
          );

        if (resultRes.documents.length > 0) {
          const result = resultRes.documents[0];

          const updatedMarksArray = marksArray.map(
            (m) => ({
              subject: m.subject.trim(),

              objective: Number(m.objective || 0),

              practical: Number(m.practical || 0),

              total:
                Number(m.objective || 0) +
                Number(m.practical || 0),
            })
          );

          await databases.updateDocument(
            DATABASE_ID,
            "exam_results",
            result.$id,
            {
              subjects: marksArray
                .map((m) => m.subject.trim())
                .join(", "),

              marksArray: JSON.stringify(
                updatedMarksArray
              ),
            }
          );
        }
      }

      setEditingSubjects(false);

      alert("Subjects updated successfully.");
    } catch (err) {
      console.error(
        "SUBJECT UPDATE ERROR:",
        err
      );

      alert(
        err?.message ||
          "Failed to update subjects."
      );
    } finally {
      setSavingSubjects(false);
    }
  };

  // ============================================
  // FETCH STUDENT AND CERTIFICATE
  // ============================================

  useEffect(() => {
    if (!id) return;

    const fetchStudent = async () => {
      try {
        const certificate =
          await databases.getDocument(
            DATABASE_ID,
            "certificates",
            id
          );

        let studentDoc = null;

        const needStudentData =
          !certificate.studentName ||
          !certificate.fatherName ||
          !certificate.motherName ||
          !certificate.surname ||
          !certificate.dob;

        if (needStudentData) {
          studentDoc = await databases.getDocument(
            DATABASE_ID,
            "student_admissions",
            certificate.studentId
          );
        }

        const resultRes =
          await databases.listDocuments(
            DATABASE_ID,
            "exam_results",
            [
              Query.equal(
                "studentId",
                certificate.studentId
              ),
            ]
          );

        if (resultRes.documents.length === 0) {
          alert("Exam result not found");
          return;
        }

        // FETCH FRANCHISE DATA
        let franchise = null;

        try {
          let franchiseEmail =
            certificate.franchiseEmail ||
            studentDoc?.franchiseEmail;

          if (
            !franchiseEmail &&
            certificate.studentId
          ) {
            const admissionDoc =
              await databases.getDocument(
                DATABASE_ID,
                "student_admissions",
                certificate.studentId
              );

            studentDoc =
              studentDoc || admissionDoc;

            franchiseEmail =
              admissionDoc.franchiseEmail;
          }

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
              franchise = franchiseRes.documents[0];
            }
          }
        } catch (err) {
          console.error(
            "FRANCHISE FETCH ERROR:",
            err
          );
        }

        setStudent({
          ...(studentDoc || {}),
          ...certificate,

          studentId: certificate.studentId,

          studentName:
            certificate.studentName ||
            studentDoc?.studentName ||
            "",

          fatherName:
            certificate.fatherName ||
            studentDoc?.fatherName ||
            "",

          motherName:
            certificate.motherName ||
            studentDoc?.motherName ||
            "",

          surname:
            certificate.surname ||
            studentDoc?.surname ||
            "",

          dob:
            certificate.dob ||
            studentDoc?.dob ||
            "",

          course:
            certificate.course ||
            studentDoc?.courseName ||
            "",

          instituteName:
            certificate.instituteName ||
            studentDoc?.instituteName ||
            "",

          duration:
            certificate.duration ||
            studentDoc?.duration ||
            "",

          coursePeriod:
            certificate.coursePeriod ||
            studentDoc?.coursePeriod ||
            "",

          certificateNo:
            certificate.certificateNo || "",

          logo:
            franchise?.logo ||
            certificate.logo ||
            "",

          franchiseSignature:
            franchise?.signature ||
            certificate.franchiseSignature ||
            "",

          ownerName:
            franchise?.ownerName ||
            franchise?.owner ||
            franchise?.name ||
            certificate.ownerName ||
            "",

          city:
            certificate.city ||
            franchise?.city ||
            "",
        });

        fetchMarks(certificate.studentId);
      } catch (err) {
        console.log(
          "STUDENT FETCH ERROR:",
          err
        );
      }
    };

    fetchStudent();
  }, [id]);

  // ============================================
  // FETCH COURSE
  // ============================================

  useEffect(() => {
    const fetchCourse = async () => {
      try {
        const res = await databases.listDocuments(
          DATABASE_ID,
          "franchise_multiple_courses",
          [
            Query.equal(
              "courseName",
              student?.course
            ),
          ]
        );

        if (res.documents.length > 0) {
          setCourseData(res.documents[0]);
        }
      } catch (err) {
        console.log(
          "COURSE FETCH ERROR:",
          err
        );
      }
    };

    if (student?.course) {
      fetchCourse();
    }
  }, [student]);

  // ============================================
  // GENERATE QR CODE
  // ============================================

  useEffect(() => {
    const generateQR = async () => {
      try {
        if (!student?.studentId) return;

        const verifyUrl =
          `https://www.bnmiindia.org/beauty-verification/${student.studentId}`;

        const qr = await QRCode.toDataURL(
          verifyUrl,
          {
            width: 300,
            margin: 1,
          }
        );

        setQrCode(qr);
      } catch (err) {
        console.log("QR ERROR:", err);
      }
    };

    if (student) {
      generateQR();
    }
  }, [student]);

  // ============================================
  // UPDATED MARKSHEET DOWNLOAD FUNCTION
  // ============================================

  const handleDownload = async () => {
    if (isDownloading) return;

    const node = printRef.current;

    if (!node) {
      alert(
        "Marksheet not found. Please refresh the page."
      );
      return;
    }

    setIsDownloading(true);

    try {
      // Wait for all fonts
      if (document.fonts?.ready) {
        await document.fonts.ready;
      }

      // Get actual displayed logo and signature
      const logoElement = node.querySelector(
        'img[alt="Institute logo"]'
      );

      const signatureElement = node.querySelector(
        'img[alt="Franchise signature"]'
      );

      // Direct retrieval first, proxy fallback second
      const [
        logoDataURL,
        signatureDataURL,
      ] = await Promise.all([
        logoElement
          ? imageToDataURL(
              logoElement.currentSrc ||
                logoElement.src,
              "Institute logo"
            )
          : null,

        signatureElement
          ? imageToDataURL(
              signatureElement.currentSrc ||
                signatureElement.src,
              "Franchise signature"
            )
          : null,
      ]);

      // Wait for background and QR images
      const images = Array.from(
        node.querySelectorAll("img")
      ).filter(
        (img) =>
          img !== logoElement &&
          img !== signatureElement
      );

      await Promise.all(
        images.map((img) =>
          waitForExportImage(
            img,
            img.alt || "Marksheet image"
          )
        )
      );

      // Generate high-quality marksheet PNG
      const canvas = await html2canvas(node, {
        scale: 3,

        useCORS: true,

        allowTaint: false,

        backgroundColor: "#ffffff",

        logging: false,

        imageTimeout: 20000,

        width: 900,

        height: 1200,

        windowWidth: 1200,

        scrollX: 0,

        scrollY: 0,

        onclone: async (clonedDocument) => {
          const clonedNode =
            clonedDocument.querySelector(
              "[data-marksheet-capture]"
            );

          if (!clonedNode) {
            throw new Error(
              "Cloned marksheet not found."
            );
          }

          // Replace institute logo with Base64
          if (logoDataURL) {
            const logoElement =
              clonedNode.querySelector(
                'img[alt="Institute logo"]'
              );

            if (logoElement) {
              logoElement.removeAttribute(
                "crossorigin"
              );

              logoElement.src = logoDataURL;

              await waitForExportImage(
                logoElement,
                "Institute logo"
              );
            }
          }

          // Replace franchise signature with Base64
          if (signatureDataURL) {
            const signatureElement =
              clonedNode.querySelector(
                'img[alt="Franchise signature"]'
              );

            if (signatureElement) {
              signatureElement.removeAttribute(
                "crossorigin"
              );

              signatureElement.src =
                signatureDataURL;

              await waitForExportImage(
                signatureElement,
                "Franchise signature"
              );
            }
          }

          // RETAIN EXISTING GRADE SUMMARY POSITION
          const gradeSummary =
            clonedNode.querySelector(
              "[data-grade-summary]"
            );

          if (gradeSummary) {
            gradeSummary.style.setProperty(
              "top",
              "905px",
              "important"
            );

            gradeSummary.style.setProperty(
              "height",
              "30px",
              "important"
            );

            gradeSummary.style.setProperty(
              "display",
              "flex",
              "important"
            );

            gradeSummary.style.setProperty(
              "align-items",
              "center",
              "important"
            );
          }

          // FIX UNSUPPORTED MODERN CSS COLORS
          const elements = [
            clonedNode,
            ...clonedNode.querySelectorAll("*"),
          ];

          elements.forEach((element) => {
            const computed =
              clonedDocument.defaultView.getComputedStyle(
                element
              );

            if (computed.color.includes("lab")) {
              element.style.setProperty(
                "color",
                "#000000",
                "important"
              );
            }

            if (
              computed.backgroundColor.includes("lab")
            ) {
              element.style.setProperty(
                "background-color",
                "#ffffff",
                "important"
              );
            }

            if (
              computed.borderColor.includes("lab")
            ) {
              element.style.setProperty(
                "border-color",
                "#000000",
                "important"
              );
            }

            element.style.setProperty(
              "box-shadow",
              "none",
              "important"
            );

            element.style.setProperty(
              "text-shadow",
              "none",
              "important"
            );

            element.style.setProperty(
              "filter",
              "none",
              "important"
            );
          });
        },
      });

      // Validate generated canvas
      if (!canvas.width || !canvas.height) {
        throw new Error(
          "Marksheet canvas is empty."
        );
      }

      // Convert canvas to PNG Blob
      const blob = await new Promise(
        (resolve, reject) => {
          canvas.toBlob((result) => {
            if (result) {
              resolve(result);
            } else {
              reject(
                new Error(
                  "Unable to generate marksheet PNG."
                )
              );
            }
          }, "image/png");
        }
      );

      // Download PNG
      saveExportBlob(
        blob,
        `${safeExportName(student.studentName)}_multiple_marksheet.png`
      );
    } catch (error) {
      console.error(
        "PNG DOWNLOAD ERROR:",
        error
      );

      alert(
        error?.message ||
          "Unable to download marksheet PNG. Please check the browser console."
      );
    } finally {
      setIsDownloading(false);
    }
  };

  // ============================================
  // TOTAL + GRADE
  // ============================================

  const total = marksArray.reduce(
    (sum, m) =>
      sum + Number(m.total || 0),
    0
  );

  const percentage = marksArray.length
    ? (
        (total / (marksArray.length * 100)) *
        100
      ).toFixed(2)
    : 0;

  // ============================================
  // SAVE PERCENTAGE
  // ============================================

  useEffect(() => {
    const savePercentage = async () => {
      try {
        if (
          !student?.studentId ||
          marksArray.length === 0
        ) {
          return;
        }

        const res = await databases.listDocuments(
          DATABASE_ID,
          "student_subject_results",
          [
            Query.equal(
              "studentId",
              student.studentId
            ),
          ]
        );

        if (res.documents.length === 0) return;

        const percent = (
          marksArray.reduce(
            (sum, m) => sum + m.total,
            0
          ) /
          (marksArray.length * 100)
        ).toFixed(2);

        await Promise.all(
          res.documents.map((doc) =>
            databases.updateDocument(
              DATABASE_ID,
              "student_subject_results",
              doc.$id,
              {
                percentage: percent,
              }
            )
          )
        );
      } catch (err) {
        console.log(
          "SAVE PERCENT ERROR:",
          err
        );
      }
    };

    savePercentage();
  }, [marksArray]);

  // ============================================
  // GRADE CALCULATION
  // ============================================

  const getGrade = () => {
    const percent = percentage;

    if (percent >= 85) return "A+";
    if (percent >= 70) return "A";
    if (percent >= 55) return "B";
    if (percent >= 40) return "C";
    if (percent >= 35) return "D";
    if (percent >= 33) return "F";

    return "F";
  };

  // ============================================
  // COURSE PERIOD
  // ============================================

  const getCoursePeriod = (durationText) => {
    if (!durationText) return "N/A";

    const today = new Date();
    const start = new Date(today);
    const end = new Date(today);

    const text = durationText.toLowerCase();

    if (text.includes("month")) {
      const months = parseInt(text) || 1;

      end.setMonth(
        end.getMonth() + months
      );
    }

    if (text.includes("year")) {
      const years = parseInt(text) || 1;

      end.setFullYear(
        end.getFullYear() + years
      );
    }

    const format = (d) =>
      d.toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });

    return `${format(start)} To ${format(end)}`;
  };

  if (!student) {
    return (
      <div className="p-10">
        Loading...
      </div>
    );
  }

  // ============================================
  // OBJECTIVE AND PRACTICAL TOTALS
  // ============================================

  const objectiveTotal = marksArray.reduce(
    (sum, m) =>
      sum + Number(m.objective || 0),
    0
  );

  const practicalTotal = marksArray.reduce(
    (sum, m) =>
      sum + Number(m.practical || 0),
    0
  );

  const objectiveOutOf = marksArray.length * 50;
  const practicalOutOf = marksArray.length * 50;
  const totalOutOf = marksArray.length * 100;

  // ============================================
  // MARKSHEET UI
  // ============================================

  return (
    <div className="p-10 bg-white">

      {/* DOWNLOAD BUTTON */}
      <button
        onClick={handleDownload}
        type="button"
        disabled={isDownloading}
        className="bg-green-600 hover:bg-green-700 text-white px-6 py-2 mb-6 rounded"
      >
        {isDownloading
          ? "Preparing PNG..."
          : "Download PNG"}
      </button>

      {/* ADMIN ONLY SUBJECT EDIT */}
      {isAdmin && !loadingUser && (
        <div className="mb-6 flex gap-3">

          {!editingSubjects ? (
            <button
              onClick={() =>
                setEditingSubjects(true)
              }
              className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2 rounded"
            >
              Edit Subjects
            </button>
          ) : (
            <>

              <button
                onClick={() => {
                  setEditingSubjects(false);
                  fetchMarks(student.studentId);
                }}
                className="bg-gray-600 hover:bg-gray-700 text-white px-6 py-2 rounded"
              >
                Cancel
              </button>

              <button
                onClick={saveSubjectChanges}
                disabled={savingSubjects}
                className={`px-6 py-2 rounded text-white ${
                  savingSubjects
                    ? "bg-gray-500 cursor-not-allowed"
                    : "bg-green-600 hover:bg-green-700"
                }`}
              >
                {savingSubjects
                  ? "Saving..."
                  : "Save Subject Changes"}
              </button>

            </>
          )}

        </div>
      )}

      {/* MULTIPLE MARKSHEET TEMPLATE */}
      {/* EXISTING LAYOUT RETAINED */}
      <div
        ref={printRef}
        data-marksheet-capture
        style={{
          width: "900px",
          height: "1200px",
          minHeight: "1200px",
          position: "relative",
          overflow: "hidden",
          boxSizing: "border-box",
        }}
      >

        {/* TEMPLATE */}
        <img
          src="/multiplemarksheet.png"
          className="absolute w-full h-full"
          alt="Multiple marksheet background"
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

        {/* LEFT SIDE */}

        {/* STUDENT NAME */}
        <div className="absolute top-[310px] left-[330px]">
          {student.studentName}
        </div>

        {/* FATHER NAME */}
        <div className="absolute top-[330px] left-[330px]">
          {student.fatherName}
        </div>

        {/* SURNAME */}
        <div className="absolute top-[352px] left-[330px]">
          {student.surname}
        </div>

        {/* MOTHER NAME */}
        <div className="absolute top-[374px] left-[330px]">
          {student.motherName}
        </div>

        {/* COURSE */}
        <div className="absolute top-[395px] left-[330px] font-bold">
          {student.course}
        </div>

        {/* INSTITUTE NAME */}
        <div className="absolute top-[417px] left-[330px] font-bold">
          {student.instituteName}
        </div>

        {/* RIGHT SIDE */}

        {/* MARKSHEET NUMBER */}
        <div className="absolute top-[334px] left-[680px]">
          {student.marksheetNo ||
            student.certificateNo}
        </div>

        {/* DATE OF BIRTH */}
        <div className="absolute top-[355px] left-[680px]">
          {student.dob
            ? new Date(student.dob)
                .toLocaleDateString("en-GB")
                .replace(/\//g, "-")
            : ""}
        </div>

        {/* COURSE PERIOD */}
        <div className="absolute top-[378px] left-[680px] text-[13px]">
          {student.coursePeriod ||
            student.duration}
        </div>

        {/* QR CODE */}
        {qrCode && (
          <img
            src={qrCode}
            alt="Verification QR code"
            className="absolute top-[240px] right-[80px] w-[90px] bg-white p-1"
          />
        )}

        {/* SUBJECT TABLE */}
        <div
          style={{
            position: "absolute",
            top: 540,
            left: 150,
            width: "650px",
            display: "flex",
            flexDirection: "column",
            gap: "7px",
          }}
        >

          {marksArray.map((m, index) => (
            <div
              key={index}
              style={{
                display: "grid",

                gridTemplateColumns:
                  "280px 60px 60px 60px 60px 70px 70px",

                alignItems: "start",

                minHeight: "20px",
              }}
            >

              {/* SUBJECT */}
              <div
                style={{
                  fontSize: "14px",
                  lineHeight: "15px",
                  wordBreak: "break-word",
                  whiteSpace: "normal",
                  paddingRight: "10px",
                }}
              >

                {editingSubjects ? (
                  <input
                    type="text"
                    value={m.subject || ""}
                    onChange={(e) =>
                      updateSubjectName(
                        index,
                        e.target.value
                      )
                    }
                    className="border border-gray-400 px-2 py-1 w-full bg-white text-black rounded"
                  />
                ) : (
                  <>
                    {index + 1}) {m.subject}
                  </>
                )}

              </div>

              {/* OBJECTIVE OUT OF */}
              <div
                style={{
                  textAlign: "center",
                  fontWeight: "bold",
                }}
              >
                50
              </div>

              {/* OBJECTIVE SCORE */}
              <div
                style={{
                  textAlign: "center",
                }}
              >
                {m.objective}
              </div>

              {/* PRACTICAL OUT OF */}
              <div
                style={{
                  textAlign: "center",
                  fontWeight: "bold",
                }}
              >
                50
              </div>

              {/* PRACTICAL SCORE */}
              <div
                style={{
                  textAlign: "center",
                }}
              >
                {m.practical}
              </div>

              {/* TOTAL OUT OF */}
              <div
                style={{
                  textAlign: "center",
                  fontWeight: "bold",
                }}
              >
                100
              </div>

              {/* TOTAL SCORE */}
              <div
                style={{
                  textAlign: "center",
                  fontWeight: "bold",
                }}
              >
                {Number(m.objective) +
                  Number(m.practical)}
              </div>

            </div>
          ))}

        </div>

        {/* TOTAL */}
        <div
          style={{
            position: "absolute",

            top: 867,

            left: 150,

            width: "650px",

            display: "grid",

            gridTemplateColumns:
              "280px 60px 60px 60px 60px 70px 70px",

            fontWeight: "bold",

            fontSize: "18px",
          }}
        >

          <div></div>

          <div style={{ textAlign: "center" }}>
            {objectiveOutOf}
          </div>

          <div style={{ textAlign: "center" }}>
            {objectiveTotal}
          </div>

          <div style={{ textAlign: "center" }}>
            {practicalOutOf}
          </div>

          <div style={{ textAlign: "center" }}>
            {practicalTotal}
          </div>

          <div style={{ textAlign: "center" }}>
            {totalOutOf}
          </div>

          <div style={{ textAlign: "center" }}>
            {total}
          </div>

        </div>

        {/* GRADE, PERCENTAGE AND TOTAL */}
        <div
          data-grade-summary
          className="absolute"
          style={{
            top: "910px",
            left: "250px",
            width: "550px",
            height: "30px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            fontSize: "16px",
            fontWeight: "bold",
            lineHeight: "20px",
            whiteSpace: "nowrap",
            boxSizing: "border-box",
          }}
        >

          <span>
            Grade: {getGrade()}
          </span>

          <span>
            Percentage: {percentage}%
          </span>

          <span>
            Total: {total}/{totalOutOf}
          </span>

        </div>

        {/* FRANCHISE SIGNATURE */}
        {student?.franchiseSignature && (
          <img
            id="sign-img"
            src={student.franchiseSignature}
            alt="Franchise signature"
            className="absolute bottom-[95px] left-[100px] w-[100px]"
          />
        )}

        {/* OWNER NAME */}
        {student?.ownerName && (
          <div className="absolute bottom-[60px] left-[100px] text-sm">

            <div className="font-semibold">
              {student.ownerName}
            </div>

            <div className="text-xs text-gray-600 font-bold">
              Controller Of Examination
            </div>

          </div>
        )}

      </div>
    </div>
  );
}