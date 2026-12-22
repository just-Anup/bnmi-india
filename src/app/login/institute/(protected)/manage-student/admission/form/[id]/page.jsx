"use client";

import { enrollmentNumber } from "@/lib/enrollment.mjs";

import { useEffect, useState, useRef } from "react";
import { useParams } from "next/navigation";
import { databases } from "@/lib/appwrite";
import { Query } from "appwrite";
import * as htmlToImage from "html-to-image";

const DATABASE_ID =
  process.env.NEXT_PUBLIC_APPWRITE_DATABASE_ID;

const COLLECTION_ID = "student_admissions";

const BUCKET_ID = "6986e8a4001925504f6b";

export default function AdmissionForm() {

  const { id } = useParams();

  const [student, setStudent] = useState(null);

  const [franchise, setFranchise] = useState(null);

  const [downloading, setDownloading] = useState(false);

  const [error, setError] = useState("");

  const printRef = useRef(null);

  useEffect(() => {

    if (!id) return;

    let cancelled = false;

    const fetchStudent = async () => {

      try {

        setError("");

        setStudent(null);

        setFranchise(null);

        const res = await databases.getDocument(
          DATABASE_ID,
          COLLECTION_ID,
          id
        );

        if (cancelled) return;

        if (res.franchiseEmail) {

          try {

            const franchiseRes =
              await databases.listDocuments(
                DATABASE_ID,
                "franchise_approved",
                [
                  Query.equal(
                    "email",
                    res.franchiseEmail
                  ),
                  Query.limit(1),
                ]
              );

            if (cancelled) return;

            if (franchiseRes.documents.length > 0) {

              setFranchise(
                franchiseRes.documents[0]
              );

            }

          } catch (err) {

            console.error(
              "Error loading franchise:",
              err
            );

          }

        }

        if (!cancelled) {

          setStudent(res);

        }

      } catch (err) {

        if (cancelled) return;

        console.error(
          "Error loading student:",
          err
        );

        setError("Unable to load admission form.");

      }

    };

    fetchStudent();

    return () => {

      cancelled = true;

    };

  }, [id]);

  // FORMAT DATE OF BIRTH

  const formatDOB = (dob) => {

    if (!dob) return "N/A";

    const value = String(dob).trim();

    // Handles YYYY-MM-DD and Appwrite ISO dates

    const isoMatch = value.match(
      /^(\d{4})-(\d{2})-(\d{2})(?:T|\s|$)/
    );

    if (isoMatch) {

      const [, year, month, day] = isoMatch;

      return `${day}/${month}/${year}`;

    }

    // Handles DD-MM-YYYY and DD/MM/YYYY

    const indianMatch = value.match(
      /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/
    );

    if (indianMatch) {

      const [, day, month, year] = indianMatch;

      return `${day.padStart(2, "0")}/${month.padStart(2, "0")}/${year}`;

    }

    return value;

  };

  // CONVERT IMAGE TO BASE64

  const toBase64 = async (url) => {

    const res = await fetch(url);

    if (!res.ok) {

      throw new Error(
        `Image loading failed: ${res.status}`
      );

    }

    const blob = await res.blob();

    return new Promise((resolve, reject) => {

      const reader = new FileReader();

      reader.onload = () => resolve(reader.result);

      reader.onerror = () =>
        reject(new Error("Image conversion failed"));

      reader.readAsDataURL(blob);

    });

  };

  // DOWNLOAD ADMISSION FORM

  const handleDownload = async () => {

    if (downloading || !printRef.current) return;

    try {

      setDownloading(true);

      const node = printRef.current;

      const images = Array.from(
        node.querySelectorAll("img")
      );

      await Promise.all(

        images.map(async (img) => {

          const src = img.src;

          if (!src.startsWith("data:")) {

            try {

              const base64 = await toBase64(src);

              img.src = base64;

            } catch (err) {

              console.error(
                "Image conversion error:",
                err
              );

            }

          }

          // Wait until the image is fully loaded

          await img.decode();

        })

      );

      await document.fonts.ready;

      const dataUrl = await htmlToImage.toPng(
        node,
        {
          quality: 1,
          pixelRatio: 3,
          cacheBust: true,
          width: node.scrollWidth,
          height: node.scrollHeight,
          backgroundColor: "#ffffff",
        }
      );

      const link = document.createElement("a");

      link.download =
        `${student.studentName}_admission_form.png`;

      link.href = dataUrl;

      link.click();

    } catch (err) {

      console.error("DOWNLOAD ERROR:", err);

      alert(
        "Unable to download the admission form. Please check that all images have loaded."
      );

    } finally {

      setDownloading(false);

    }

  };

  if (error) {

    return (

      <div className="p-10 text-center text-red-600">

        {error}

      </div>

    );

  }

  if (!student) {

    return (

      <div className="p-10 text-center">

        Loading...

      </div>

    );

  }

  return (

    <div className="flex justify-center p-10 bg-gray-100">

      <div
        ref={printRef}
        className="relative w-[900px] shrink-0 bg-white shadow"
      >

        {/* TEMPLATE */}

        <img
          src="/admi.png"
          className="w-full block"
          alt="Admission Template"
        />

        {/* FRANCHISE LOGO */}

        {franchise?.logo && (

          <div className="absolute top-[10px] left-[410px] w-[135px] h-[135px] overflow-hidden bg-white rounded-full border-4 border-white flex items-center justify-center shadow-md">

            <img
              src={franchise.logo}
              className="w-full h-full object-cover rounded-full"
              alt="Institute Logo"
            />

          </div>

        )}

        {/* INSTITUTE NAME */}

        <div className="absolute top-[160px] text-center w-full text-3xl font-bold">

          {franchise?.instituteName || ""}

        </div>

        {/* STUDENT PHOTO - COMPLETE IMAGE WITHOUT CROPPING */}

        {student.photoId && (

          <div
            className="absolute top-[250px] right-[120px] w-[100px] h-[100px] flex items-center justify-center overflow-hidden bg-white"
          >

            <img
              src={`${process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT}/storage/buckets/${BUCKET_ID}/files/${student.photoId}/view?project=${process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID}`}
              alt={student.studentName || "Student Photo"}
              className="w-full h-full object-contain object-center"
              style={{
                width: "100%",
                height: "100%",
                objectFit: "contain",
                objectPosition: "center",
                display: "block",
              }}
            />

          </div>

        )}

        {/* ENROLLMENT NUMBER */}

        <div
          className="
            absolute
            bottom-[250px]
            right-[60px]
            text-[12px]
            leading-[16px]
            font-semibold
          "
        >

          Enrollment No. {enrollmentNumber(student.$id)}

        </div>

        {/* ROLL NUMBER */}

        <div className="absolute top-[320px] right-[250px] text-lg font-semibold">

          Roll No: {student.rollNumber || ""}

        </div>

        {/* ADMISSION DATE */}

        <div className="absolute top-[320px] left-[260px] text-lg">

          {student.admissionDate || ""}

        </div>

        {/* COURSE NAME */}

        <div className="absolute top-[365px] left-[210px] text-lg">

          {student.courseName || ""}

        </div>

        {/* STUDENT NAME */}

        <div className="absolute top-[408px] left-[210px] text-lg">

          {student.studentName || ""}

        </div>

        {/* FATHER NAME */}

        <div className="absolute top-[450px] left-[210px] text-lg">

          {student.fatherName || ""}

        </div>

        {/* MOTHER NAME */}

        <div className="absolute top-[495px] left-[210px] text-lg">

          {student.motherName || ""}

        </div>

        {/* MOBILE */}

        <div className="absolute top-[670px] w-[200px] left-[240px] text-lg">

          {student.mobile || ""}

        </div>

        {/* ALT MOBILE */}

        <div className="absolute top-[670px] left-[620px] text-lg">

          {student.altMobile || ""}

        </div>

        {/* AADHAR */}

        <div className="absolute top-[537px] left-[260px] text-lg">

          {student.aadhar || ""}

        </div>

        {/* EMAIL */}

        <div className="absolute top-[580px] left-[170px] text-lg">

          {student.email || ""}

        </div>

        {/* QUALIFICATION */}

        <div className="absolute top-[625px] left-[230px] text-lg">

          {student.qualification || ""}

        </div>

        {/* GENDER */}

        <div className="absolute top-[624px] left-[550px] text-lg">

          {student.gender || ""}

        </div>

        {/* ADDRESS */}

        <div className="absolute top-[705px] left-[250px] w-[600px] text-lg">

          {student.address || ""}

        </div>

        {/* STUDENT SIGNATURE */}

        {student.signatureId && (

          <img
            src={`${process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT}/storage/buckets/${BUCKET_ID}/files/${student.signatureId}/view?project=${process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID}`}
            className="absolute top-[760px] left-[250px] w-[80px] h-[40px] object-contain"
            alt="Student Signature"
          />

        )}

        {/* DATE OF BIRTH */}

        <div
          className="
            absolute
            top-[760px]
            left-[500px]
            h-[40px]
            flex
            items-center
            text-lg
            text-black
            whitespace-nowrap
          "
        >

          <span className="font-semibold mr-2">

            DOB -

          </span>

          <span>

            {formatDOB(
              student.dob ||
              student.dateOfBirth ||
              student.DOB
            )}

          </span>

        </div>

        {/* COURSE FEES */}

        <div className="absolute top-[890px] left-[200px] text-lg">

          {student.courseFees ?? ""}

        </div>

        {/* PAID FEES */}

        <div className="absolute top-[890px] left-[450px] text-lg">

          {student.feesReceived ?? ""}

        </div>

        {/* BALANCE */}

        <div className="absolute top-[890px] left-[690px] text-lg">

          {student.balance ?? ""}

        </div>

        {/* BATCH */}

        <div className="absolute top-[955px] left-[200px] text-lg">

          {student.batch || ""}

        </div>

        {/* REGISTERED PERSON */}

        <div className="absolute top-[955px] left-[500px] text-lg">

          {student.createdByName || ""}

        </div>

        {/* FRANCHISE SIGNATURE */}

        {franchise?.signature && (

          <img
            src={franchise.signature}
            className="absolute bottom-[150px] right-[65px] w-[150px] h-[50px]"
            alt="Franchise Signature"
          />

        )}

        {/* FRANCHISE EMAIL */}

        <div className="absolute bottom-[70px] text-center w-full text-lg">

          Email: {franchise?.email || ""}

        </div>

        {/* FRANCHISE ADDRESS */}

        <div className="absolute bottom-[95px] text-sm text-center w-full px-55">

          Address: {franchise?.address || ""},{" "}
          {franchise?.city || ""},{" "}
          {franchise?.state || ""}

        </div>

        {/* FRANCHISE OWNER */}

        <div className="absolute bottom-[120px] right-[70px] text-lg">

          {franchise?.name || ""}

        </div>

      </div>

      {/* BUTTONS */}

      <div className="fixed top-20 right-20 flex gap-4 print:hidden">

        <button
          onClick={() => window.print()}
          className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2 rounded shadow-lg transition-all"
        >
          Print Admission Form
        </button>

        <button
          onClick={handleDownload}
          disabled={downloading}
          className="bg-green-600 hover:bg-green-700 text-white px-6 py-2 rounded shadow-lg disabled:opacity-50 disabled:cursor-not-allowed transition-all"
        >

          {downloading
            ? "Downloading..."
            : "Download Admission Form"}

        </button>

      </div>

    </div>

  );

}