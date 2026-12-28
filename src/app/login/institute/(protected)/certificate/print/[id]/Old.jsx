"use client";

import {
  enrollmentNumber
} from "@/lib/enrollment.mjs";

export const dynamic = "force-dynamic";

import { useEffect, useState } from "react";
import QRCode from "qrcode"; // ✅ ADDED
import {
  usePrintSource,
} from "@/lib/bnmi-designs/PrintSource";
import * as htmlToImage from "html-to-image";
import { useRef } from "react";
import { useParams } from "next/navigation";
import { Query } from "appwrite";

const BUCKET_ID = "6986e8a4001925504f6b";
const DATABASE_ID = process.env.NEXT_PUBLIC_APPWRITE_DATABASE_ID;


function calculateCoursePeriod(durationText) {
  if (!durationText) return "";

  const text = String(durationText).toLowerCase();
  const amount = parseInt(text.match(/\d+/)?.[0] || "1", 10);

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



export default function PrintCertificate({ approvedRecord }) {

  const {
  databases,
  account,
} = usePrintSource();

  const { id } = useParams();

  const [percentage, setPercentage] = useState(0);
  const [student, setStudent] = useState(null);
  const [certificateNo, setCertificateNo] = useState("");
  const [editMode, setEditMode] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loadingUser, setLoadingUser] = useState(true);


  const printRef = useRef();

  useEffect(() => {

    if (!id) return;

    const loadCertificate = async () => {

      try {

        // ✅ CERTIFICATE
        const cert = approvedRecord;


        // ✅ STUDENT
        let studentData = null;

        // Only fetch student if some required field is missing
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
          !cert.subjects;

        if (needStudentData) {
          studentData = await databases.getDocument(
            DATABASE_ID,
            "student_admissions",
            cert.studentId
          );
        }


        // ✅ FETCH FRANCHISE
   let franchiseData = null;

try {

 const needFranchiseData = true;

if (needFranchiseData) {

    const franchiseEmail =
      cert.franchiseEmail ||
      studentData?.franchiseEmail;

    if (franchiseEmail) {

      const franchiseRes =
        await databases.listDocuments(
          DATABASE_ID,
          "franchise_approved",
          [
            Query.equal("email", franchiseEmail)
          ]
        );

      if (franchiseRes.documents.length > 0) {
        franchiseData = franchiseRes.documents[0];
      }

    }

  }

} catch (err) {

  console.log("FRANCHISE ERROR:", err);

}





        // ✅ ISSUE DATE FROM CERTIFICATE COLLECTION
        // ✅ UNIVERSAL ISSUE DATE FORMATTER
        let formattedIssueDate = "";

        if (cert.issueDate) {

          // ✅ IF ALREADY FORMATTED
          if (
            cert.issueDate.includes("-") &&
            cert.issueDate.length <= 10
          ) {

            formattedIssueDate = cert.issueDate;

          } else {

            // ✅ ISO DATE FORMAT
            formattedIssueDate =
              new Date(cert.issueDate)
                .toLocaleDateString("en-GB")
                .replace(/\//g, "-");
          }
        }

        // ✅ VERIFY URL
        const verifyUrl =
          cert.verifyUrl ||
          `https://www.bnmiindia.org/beauty-verification/${cert.studentId}`;

        // ✅ QR
        let qrCodeImage = cert.qrCode || "";

        if (!qrCodeImage) {

          try {

            qrCodeImage =
              await QRCode.toDataURL(verifyUrl);

          } catch (err) {

            console.log("QR ERROR:", err);

          }
        }


        // ✅ FINAL DATA
        const finalData = {

          // ✅ STUDENT DATA
          ...(studentData || {}),

          // ✅ CERTIFICATE DATA
          ...(cert || {}),

          // ✅ FORCE VALUES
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


   duration:
  cert.duration ||
  studentData?.duration ||
  studentData?.courseDuration ||
  "",

   coursePeriod:
  String(
    cert.duration ||
    studentData?.duration ||
    studentData?.courseDuration ||
    ""
  ).toLowerCase().includes("day")
    ? calculateCoursePeriod(
        cert.duration ||
        studentData?.duration ||
        studentData?.courseDuration
      )
    : cert.coursePeriod ||
      studentData?.coursePeriod ||
      calculateCoursePeriod(
        cert.duration ||
        studentData?.duration ||
        studentData?.courseDuration
      ) ||
      "",

         marks:
  cert.marks ??
  studentData?.marks ??
  "",

          grade:
            cert.grade || "",

         instituteName:
  cert.instituteName ||
  studentData?.instituteName ||
  "",

          city:
          franchiseData?.city ||
            cert.city ||
            "",

          qrCode:
            qrCodeImage || "",

          verifyUrl,

          enrollmentNumber: enrollmentNumber(cert.studentId),

          certificateNo:
            cert.certificateNo || "",

          issueDate:
            formattedIssueDate || "",

         logo:
         franchiseData?.logo ||
         cert.logo ||
"",

          ownerName:
            cert.ownerName ||
            franchiseData?.ownerName ||
            franchiseData?.owner ||
            franchiseData?.name ||
            "Controller",


     
franchiseSignature:
  franchiseData?.signature ||
  franchiseData?.franchiseSignature ||
  cert.franchiseSignature ||
  "",


photoId:
  cert.photoId ||
  studentData?.photoId ||
  "",

         signatureId:
  cert.signatureId ||
  studentData?.signatureId ||
  "",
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


  useEffect(() => {

  const fetchPercentage = async () => {

    if (!student?.studentId) return;

    // Only Multiple Course
  const type = String(student.courseType || "")
  .trim()
  .toLowerCase();

if (type !== "multiple") {

    setPercentage(student.marks || 0);

    return;

}

    try {

      const res = await databases.listDocuments(
        DATABASE_ID,
        "student_subject_results",
        [
          Query.equal("studentId", student.studentId)
        ]
      );

      if (res.documents.length === 0) {

        setPercentage(student.marks || 0);

        return;

      }

      const total = res.documents.reduce(
        (sum, item) => sum + Number(item.total || 0),
        0
      );

      const percent = (
        total / res.documents.length
      ).toFixed(2);

      setPercentage(percent);

    }

    catch (err) {

      console.log(err);

      setPercentage(student.marks || 0);

    }

  };

  fetchPercentage();

}, [student]);


  if (!student) return <p className="p-10">Loading certificate...</p>;

  const handleChange = (field, value) => {
    setStudent((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const saveCertificate = async () => {
    try {

      // -------------------------
      // 1. UPDATE CERTIFICATE
      // -------------------------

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

          marks: student.marks,
        }
      );



      // -------------------------
      // 2. UPDATE STUDENT
      // -------------------------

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



      // -------------------------
      // 3. UPDATE EXAM RESULT
      // -------------------------

      const exam = await databases.listDocuments(
        DATABASE_ID,
        "exam_results",
        [
          Query.equal("studentId", student.studentId)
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



      // -------------------------
      // 4. UPDATE SUBJECT RESULT
      // -------------------------

      const subject = await databases.listDocuments(
        DATABASE_ID,
        "student_subject_results",
        [
          Query.equal("studentId", student.studentId)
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

    }

    catch (err) {

      console.log(err);

      alert(err.message);

    }

  };


  // ✅ PHOTO
  const photoUrl = student.photoId
    ? `${process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT}/storage/buckets/${BUCKET_ID}/files/${student.photoId}/view?project=${process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID}`
    : null;

  // ✅ STUDENT SIGNATURE FROM STUDENT ADMISSION
  const signatureUrl = student.signatureId
    ? `${process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT}/storage/buckets/${BUCKET_ID}/files/${student.signatureId}/view?project=${process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID}`
    : null;

  // ✅ FRANCHISE SIGNATURE FROM FRANCHISE APPROVAL
  // ✅ FRANCHISE SIGNATURE (DIRECT URL)
  const franchiseSign =
    student.franchiseSignature || null;


  // ✅ COURSE DURATION FUNCTION (UNCHANGED)
  const getCourseDuration = (durationText) => {

    if (!durationText) return "N/A";

    const today = new Date();

    // ✅ END DATE = TODAY
    const end = new Date(today);

    // ✅ START DATE = TODAY
    const start = new Date(today);

    const text = durationText.toLowerCase();

    // ✅ YEAR
    if (text.includes("year")) {
      const years = parseInt(text) || 1;
      start.setFullYear(start.getFullYear() - years);
    }

    // ✅ MONTH
    if (text.includes("month")) {
      const months = parseInt(text) || 1;
      start.setMonth(start.getMonth() - months);
    }

    // ✅ ONE DAY FOR PERFECT RANGE
    start.setDate(start.getDate() + 1);

    const format = (date) =>
      date.toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });

    return `${format(start)} To ${format(end)}`;
  };



  const toBase64 = async (url) => {
    const res = await fetch(url);
    const blob = await res.blob();

    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result);
      reader.readAsDataURL(blob);
    });
  };

  const handleDownload = async () => {
    try {
      const node = printRef.current;


      // ✅ convert images before capture
      const images = node.querySelectorAll("img");

      for (let img of images) {
        const src = img.src;

        if (!src.startsWith("data:")) {
          try {
            const base64 = await toBase64(src);
            img.src = base64;
          } catch (err) {
            console.log("IMAGE CONVERT ERROR:", err);
          }
        }
      }

      const dataUrl = await htmlToImage.toPng(node, {
        quality: 1,
        pixelRatio: 3,
        cacheBust: true,

        // 🔥 FIX CUT ISSUE
        width: node.scrollWidth,
        height: node.scrollHeight,

        style: {
          transform: "scale(1)",
          transformOrigin: "top left",
          overflow: "visible"
        }
      });
      const link = document.createElement("a");
      link.download = `${student.studentName}_certificate.png`;
      link.href = dataUrl;
      link.click();

    } catch (err) {
      console.log("DOWNLOAD ERROR:", err);
    }
  };


  const printPage = () => window.print();

const getGrade = (percent) => {
  const m = Number(percent);

  if (m >= 85) return "A+";
  if (m >= 70) return "A";
  if (m >= 55) return "B";
  if (m >= 40) return "C";
  if (m >= 35) return "D";
  if (m >= 33) return "F";

  return "F";
};

const grade = getGrade(percentage);

  return (

    <div className="p-10">

      <button
        onClick={handleDownload}
        className="bg-green-600 text-white px-6 py-2 mb-6 ml-4"
      >
        Download Certificate
      </button>

      {/* EDIT BUTTON */}
      {isAdmin && (

        <div className="mb-6 flex gap-4">

          <button
            onClick={() => setEditMode(!editMode)}
            className="bg-blue-600 text-white px-5 py-2 rounded"
          >
            {editMode ? "Close Edit" : "Edit Certificate"}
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
              handleChange("studentName", e.target.value)
            }
            placeholder="Student Name"
            className="border p-3 rounded"
          />

          <input
            type="text"
            value={student.fatherName || ""}
            onChange={(e) =>
              handleChange("fatherName", e.target.value)
            }
            placeholder="Father Name"
            className="border p-3 rounded"
          />

          <input
            type="text"
            value={student.motherName || ""}
            onChange={(e) =>
              handleChange("motherName", e.target.value)
            }
            placeholder="Mother Name"
            className="border p-3 rounded"
          />

          <input
            type="text"
            value={student.course || ""}
            onChange={(e) =>
              handleChange("course", e.target.value)
            }
            placeholder="Course Name"
            className="border p-3 rounded"
          />

          <input
            type="text"
            value={student.duration || ""}
            onChange={(e) =>
              handleChange("duration", e.target.value)
            }
            placeholder="Course Duration"
            className="border p-3 rounded"
          />

          <input
            type="text"
            value={student.coursePeriod || ""}
            onChange={(e) =>
              handleChange("coursePeriod", e.target.value)
            }
            placeholder="Course Period"
            className="border p-3 rounded"
          />

          <input
            type="text"
            value={student.grade || ""}
            onChange={(e) =>
              handleChange("grade", e.target.value)
            }
            placeholder="Grade"
            className="border p-3 rounded"
          />

          <input
            type="text"
            value={student.marks || ""}
            onChange={(e) =>
              handleChange("marks", e.target.value)
            }
            placeholder="Marks"
            className="border p-3 rounded"
          />

          <input
            type="text"
            value={student.instituteName || ""}
            onChange={(e) =>
              handleChange("instituteName", e.target.value)
            }
            placeholder="Institute Name"
            className="border p-3 rounded"
          />

          <input
            type="text"
            value={student.city || ""}
            onChange={(e) =>
              handleChange("city", e.target.value)
            }
            placeholder="City"
            className="border p-3 rounded"
          />

          <input
            type="text"
            value={student.issueDate || ""}
            onChange={(e) =>
              handleChange("issueDate", e.target.value)
            }
            placeholder="Issue Date"
            className="border p-3 rounded"
          />

        </div>

      )}


      <div
        ref={printRef}
        style={{
          width: "900px",
          height: "1200px",
          position: "relative",
          overflow: "visible"
        }}
      >

        {/* TEMPLATE */}
        <img src="/certificate.png" className="absolute w-full h-full" />

        {/* LOGO */}
        {student.logo && (
          <div className="absolute top-[10px] left-[410px] w-[135px] h-[135px] overflow-hidden bg-white rounded-full border-4 border-white flex items-center justify-center shadow-md">
            <img
              src={student.logo}
              className="w-full h-full object-cover rounded-full"
            />
          </div>

        )}

        {/* <div className="absolute top-[535px] left-[390px] w-[140px] h-[60px] bg-white flex items-center justify-center overflow-hidden">
          {signatureUrl && (
            <img
              src={signatureUrl}
              className="max-w-full max-h-full object-contain"
            />
          )}
        </div> */}

        {/* PHOTO */}
        <div className="absolute top-[360px] left-[380px] w-[160px] h-[175px] overflow-hidden bg-white">
          {photoUrl && (
            <img src={photoUrl} className="w-full h-full " />
          )}
        </div>


        {/* NAME */}
        <div className="absolute top-[650px] left-[10px] w-full text-center">

          <div className="text-3xl font-bold flex items-center justify-center gap-3 flex-wrap">

            {/* STUDENT NAME */}
            <span>
              {student.studentName || student.name || ""}
            </span>

            {/* FATHER NAME */}
            {student.showFatherInCertificate && (
              <span className="text-3xl font-semibold">
                {student.relationType || "S/O"} {student.fatherName || ""}
              </span>
            )}

            {/* MOTHER NAME */}
            {student.showMotherInCertificate && (
              <span className="text-3xl font-semibold">
                M/O {student.motherName || ""}
              </span>
            )}

          </div>

        </div>


        {/* COURSE */}
        <div className="absolute top-[827px] left-[0px] font-bold w-full text-center text-xl">
          {student.course}
        </div>

        {/* COURSE DURATION */}
        <div
          className="absolute top-[854px] left-[0px] font-semibold w-full text-center text-[15px]"
        >
          Course Period: {student.duration || "N/A"}
        </div>

        <div
          className="absolute top-[874px] left-[0px] font-semibold w-full text-center text-[15px]"
        >
          Course Duration: {student.coursePeriod || "N/A"}
        </div>

        {/* GRADE */}
        <div className="absolute top-[770px] left-[535px] font-bold text-2xl">
          {grade}
        </div>
        {/* MARKS */}
       {/* PERCENTAGE */}

<div className="absolute top-[770px] left-[660px] font-bold text-2xl">

{
student.courseType === "multiple"
? `${percentage}%`
: `${student.marks}.00%`
}

</div>

        {/* ✅ QR (NOW WORKING WITH WEBSITE) */}
        {student.qrCode && (
          <img
            src={student.qrCode}
            className="absolute top-[300px] right-[100px] w-[120px]"
          />
        )}

     {/* CERTIFICATE DETAILS */}

<div className="absolute bottom-[107px] left-[340px] font-semibold">

  {/* ENROLLMENT NUMBER */}

  {student.enrollmentNumber && (

    <div className="text-[12px] whitespace-nowrap">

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
        {/* INSTITUTE */}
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
          {[student.city].filter(Boolean).join(", ")}
        </div>

        {/* SIGNATURE */}
        <div className="absolute top-[535px] left-[390px] w-[140px] h-[60px] bg-white flex items-center justify-center overflow-hidden">
          {signatureUrl && (
            <img
              src={signatureUrl}
              className="max-w-full max-h-full object-contain"
            />
          )}
        </div>

        {/* FRANCHISE SIGN */}
        {franchiseSign && (
          <img
            src={franchiseSign}
            className="absolute bottom-[90px] left-[100px] w-[100px]"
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