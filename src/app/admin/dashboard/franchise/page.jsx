'use client'

export const dynamic = "force-dynamic";

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { account, databases, storage } from '@/lib/appwrite'
import QRCode from "qrcode";
import { ID, Query } from 'appwrite'
import * as htmlToImage from "html-to-image";

const BUCKET_ID = "6986e8a4001925504f6b"

const DATABASE_ID = process.env.NEXT_PUBLIC_APPWRITE_DATABASE_ID

function ImageUpload({ field, label, savedUrl, onFile }) {
  const [preview, setPreview] = useState("");

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  return (
    <div className="min-w-0 rounded-lg border border-gray-200 bg-white p-3">
      <label htmlFor={field} className="text-sm font-medium text-gray-900">
        {label}
      </label>
      <div className="my-2 flex h-20 items-center justify-center rounded-md bg-gray-50">
        {preview || savedUrl ? (
            <img
              src={preview || savedUrl}
              alt={`${preview ? "Selected" : "Saved"} ${label}`}
              className="h-full max-w-full object-contain"
            />
            ) : (
            <span className="text-sm text-gray-500">No image saved</span>
          )}
      </div>
      <input
        type="file"
        id={field}
        name={field}
        accept="image/*"
        onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            onFile(file || null);
            setPreview(file ? URL.createObjectURL(file) : "");
        }}
        className="w-full rounded-lg border p-2 text-sm text-gray-800"
      />
      <p className="mt-2 text-xs text-gray-600">
        {preview ? "Selected for upload" : savedUrl ? "Saved in Appwrite" : "Optional"}
      </p>
    </div>
  );
}

export default function Dashboard() {
  const router = useRouter()

  const [pending, setPending] = useState([])
  const [approved, setApproved] = useState([])
  const [rejected, setRejected] = useState([])

  const [activeTab, setActiveTab] = useState('pending')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)

  const [stats, setStats] = useState({})
  const [editing, setEditing] = useState(null)
  const [editData, setEditData] = useState({})

  const [selectedFranchise, setSelectedFranchise] = useState(null)
  const [showIdCard, setShowIdCard] = useState(false)
  const [showPrint, setShowPrint] = useState(false)

  const [logoFile, setLogoFile] = useState(null)
  const [photoFile, setPhotoFile] = useState(null)
  const [certificateLogoFile, setCertificateLogoFile] = useState(null)
  const [signatureFile, setSignatureFile] = useState(null)
  const [plans, setPlans] = useState([]);

  /* ---------------- FETCH DATA ---------------- */

  const fetchAll = async () => {
    setLoading(true);
    try {
    const { jwt } = await account.createJWT();

const response = await fetch(
  "/api/fetch-franchise-data",
  {
    headers: {
      "x-appwrite-jwt": jwt,
    },

    cache: "no-store",
  }
);
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || "Could not load franchise data.");
      }
      setPending(Array.isArray(data.pending) ? data.pending : []);
      setApproved(Array.isArray(data.approved) ? data.approved : []);
      setRejected(Array.isArray(data.rejected) ? data.rejected : []);
    } catch (error) {
      alert(error?.message || "Could not load franchise data.");
    } finally {
      setLoading(false);
    }
  };

  const openIdCard = (req) => {
    setSelectedFranchise(req)
    setShowIdCard(true)
  }

  const openPrint = (req) => {
    setSelectedFranchise(req)
    setShowPrint(true)
  }

  /* ---------------- DELETE ---------------- */
  const deleteFranchise = async (req) => {
    try {
      const confirmDelete = confirm("Are you sure you want to delete this franchise?")

      if (!confirmDelete) return

      await databases.deleteDocument(
        DATABASE_ID,
        'franchise_approved',
        req.$id
      )

      alert("Franchise deleted successfully")

      fetchAll()
    } catch (error) {
      console.error(error)
      alert("Delete failed")
    }
  }

  /* ---------------- FETCH STATS ---------------- */

  const fetchStats = async () => {
    try {
      // =========================
      // LOAD ALL TOGETHER
      // =========================

      const [
          admissions,
          enquiries,
          certificates
        ] = await Promise.all([

          databases.listDocuments(
            DATABASE_ID,
            "student_admissions",
            [
              Query.limit(5000)
            ]
          ),

          databases.listDocuments(
            DATABASE_ID,
            "student_enquiries",
            [
              Query.limit(5000)
            ]
          ),

          databases.listDocuments(
            DATABASE_ID,
            "certificates",
            [
              Query.limit(5000)
            ]
          )

        ]);

      const data = {};

      // =========================
      // ADMISSIONS COUNT
      // =========================

      admissions.documents.forEach((item) => {
        const email = item.franchiseEmail;

        if (!email) return;

        if (!data[email]) {
          data[email] = {
            admissions: 0,
            enquiries: 0,
            courier: 0
          };
        }

        data[email].admissions++;
      });

      // =========================
      // ENQUIRIES COUNT
      // =========================

      enquiries.documents.forEach((item) => {
        const email = item.franchiseEmail;

        if (!email) return;

        if (!data[email]) {
          data[email] = {
            admissions: 0,
            enquiries: 0,
            courier: 0
          };
        }

        data[email].enquiries++;
      });

      // =========================
      // COURIER WALLET
      // =========================

      certificates.documents.forEach((item) => {
        const email = item.franchiseEmail;

        if (!email) return;

        if (!data[email]) {
          data[email] = {
            admissions: 0,
            enquiries: 0,
            courier: 0
          };
        }

        // ₹50 per certificate
        data[email].courier += 50;
      });

      setStats(data);
    } catch (err) {
      console.log("FETCH STATS ERROR:", err);
    }
  };

  const fetchPlans = async () => {
    try {
      const res = await databases.listDocuments(
        DATABASE_ID,
        "franchise_plans"
      );

      setPlans(res.documents);
    } catch (err) {
      console.error("Plan fetch error:", err);
    }
  };

  useEffect(() => {
    let cancelled = false;

    // Retire the previous one-hour copy of the franchise records.
    try {
      localStorage.removeItem("bnmi-franchise-cache");
    } catch {
      // The dashboard also works with browser storage disabled.
    }

    const loadDashboard = async () => {
      try {
        const user = await account.get();
        if (cancelled) return;
        if (user.email !== 'bnmiindia123@gmail.com') {
          router.replace('/login');
          return;
        }
        fetchAll();
        fetchStats();
        fetchPlans();
      } catch {
        if (!cancelled) router.replace('/login');
      }
    };

    loadDashboard();
    return () => {
      cancelled = true;
    };
  }, [router]);

  /* ---------------- APPROVE ---------------- */
  const fixQR = async (req) => {
    try {
      const BASE_URL =
        process.env.NEXT_PUBLIC_SITE_URL ||
        "https://www.bnmiindia.org";

      const verifyUrl =
        `${BASE_URL}/verify/${req.$id}`;

      const qrCode = await QRCode.toDataURL(verifyUrl)

      await databases.updateDocument(
        DATABASE_ID,
        'franchise_approved',
        req.$id,
        { qrCode, verifyUrl }
      )

      alert("QR Updated")
    } catch (err) {
      console.error("FIX QR ERROR:", err)
      alert("QR fix failed")
    }
  }
  const approveFranchise = async (req) => {
    try {
      const response = await fetch("/api/approve-franchise", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(req)
      });

      const data = await response.json();

      // IMPORTANT
      // DO NOT THROW ERROR IF DOC ALREADY CREATED

      if (data.success) {
        alert("Franchise approved successfully");

        fetchAll();
      } else {
        alert(data.error || "Approval failed");
      }
    } catch (err) {
      console.error("APPROVE FRONTEND ERROR:", err);

      alert(err.message);
    }
  };

  /* ---------------- REJECT ---------------- */

  const rejectFranchise = async (req) => {
    try {
      const res = await fetch("/api/reject-franchise", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(req)
      });

      const data = await res.json();

      if (!data.success) {
        throw new Error(data.error || "Reject failed");
      }

      alert("Franchise rejected successfully");

      fetchAll();
    } catch (err) {
      console.error(err);

      alert(err.message);
    }
  };

  /* ---------------- LOGIN ---------------- */

  const loginAsFranchise = (req) => {
    router.push(`/login/institute?email=${req.email}&password=${req.password}`)
  }

  /* ---------------- EDIT ---------------- */

  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const editRequest = useRef(0);
  const uploads = useRef(new Map());

  const openEdit = async (req) => {
    if (savingRef.current) return;
    const request = ++editRequest.current;

    try {
      const doc = await databases.getDocument(
        DATABASE_ID, "franchise_approved", req.$id
      );
      if (request !== editRequest.current) return;
      if (doc.$id !== req.$id) throw new Error("Wrong franchise document.");

      setLogoFile(null);
      setPhotoFile(null);
      setCertificateLogoFile(null);
      setSignatureFile(null);
      uploads.current.clear();

      const original = { ...doc, certificateDesign: doc.certificateDesign || "old" };
      setEditing(original);
      setEditData({ ...original });
    } catch (err) {
      if (request === editRequest.current) alert(err.message);
    }
  };

  const saveEdit = async () => {
    if (!editing || savingRef.current) return;

    const id = editing.$id;
    const collection = "franchise_approved";
    const changes = {};
    const fields = [
      "certificateDesign", "name", "email", "password", "mobile",
      "plan", "state", "city", "pincode", "instituteName", "atcCode",
      "address", "verificationDate", "expireDate"
    ];

    for (const key of fields) {
      if (editData[key] !== editing[key]) changes[key] = editData[key];
    }

    const files = Object.entries({
      logo: logoFile,
      ownerPhoto: photoFile,
      certificateLogo: certificateLogoFile,
      signature: signatureFile
    }).filter(([, file]) => file);

    const name = editData.newPlanName?.trim();
    const amount = editData.newPlanAmount;
    if ((name || amount) && (!name || !amount || !Number.isFinite(Number(amount)))) {
      return alert("Enter both a custom plan name and amount.");
    }
    if (!files.length && !Object.keys(changes).length && !name) {
      return alert("Choose an image or edit a field first.");
    }

    savingRef.current = true;
    setSaving(true);
    let stage = "Preparing the update";

    try {
      for (const [key, file] of files) {
        stage = `Uploading ${key}`;
        if (!file.size) throw new Error("The selected file is empty.");

        if (!uploads.current.has(file)) {
          const result = await storage.createFile(BUCKET_ID, ID.unique(), file);
          if (!result?.$id) throw new Error("No file ID returned.");
          const url = storage.getFileView(BUCKET_ID, result.$id).toString();
          if (!url) throw new Error("No file URL returned.");
          uploads.current.set(file, url);
        }
        changes[key] = uploads.current.get(file);
      }

      if (name) {
        stage = "Creating the custom plan";
        const plan = await databases.createDocument(
          DATABASE_ID, "franchise_plans", ID.unique(), { name, amount: Number(amount) }
        );
        changes.plan = name;
        setPlans((list) => [...list, plan]);
        setEditData((d) => ({ ...d, plan: name, newPlanName: "", newPlanAmount: "" }));
      }

      stage = "Updating the approved franchise";
      await databases.updateDocument(DATABASE_ID, collection, id, changes);

      try {
        localStorage.removeItem("bnmi-franchise-cache");
      } catch {
        // Browser storage may be disabled.
      }

      stage = "Update sent, but verification failed";
      const saved = await databases.getDocument(DATABASE_ID, collection, id);
      if (saved.$id !== id) throw new Error("Document ID mismatch.");

      for (const [key] of files) {
        if (saved[key] !== changes[key]) {
          throw new Error(`The saved ${key} does not match the uploaded file.`);
        }
      }

      setApproved((list) => list.map((item) => item.$id === id ? saved : item));

      const warnings = [];
      const userId = editing.userId;
      const syncLogin = async (path, data) => {
        try {
          if (!userId || userId === "manual-user") throw new Error("No linked user.");
          const res = await fetch(path, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ userId, ...data })
          });
          const body = await res.json();
          if (!res.ok || !body.success) throw new Error(body.error || "Sync failed.");
        } catch (err) {
          warnings.push(`Login sync failed (${path}). ${err.message}`);
        }
      };

      if (changes.email) await syncLogin("/api/change-email", { email: changes.email });
      if (changes.password) {
        await syncLogin("/api/change-password", { newPassword: changes.password });
      }

      uploads.current.clear();
      setEditing(null);
      setEditData({});
      setLogoFile(null);
      setPhotoFile(null);
      setCertificateLogoFile(null);
      setSignatureFile(null);

      alert([
          changes.signature ? "Signature saved and verified." : "Franchise updated.",
          `Approved document ID: ${id}`,
          ...warnings
      ].join("\n"));
    } catch (err) {
      alert(`${stage}.\n${collection} / ${id}\n${err?.response?.message || err.message}`);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const fixUser = async (req) => {
    try {
      // ✅ 1. Create / Get user
      const res = await fetch("/api/create-user", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          email: req.email,
          password: req.password
        })
      });

      const data = await res.json();

      if (!data.userId) {
        throw new Error(data.error || "User creation failed");
      }

      const userId = data.userId;

      // ✅ 2. FORCE UPDATE PASSWORD IN AUTH (IMPORTANT)
      await fetch("/api/change-password", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          userId,
          newPassword: req.password
        })
      });

      // ✅ 3. Save userId in DB
      await databases.updateDocument(
        DATABASE_ID,
        "franchise_approved",
        req.$id,
        { userId }
      );

      alert("User fixed successfully ✅");

      fetchAll();
    } catch (err) {
      console.error(err);
      alert("Fix failed: " + err.message);
    }
  };
  /* ---------------- FILTER ---------------- */

  const getCurrentData = () => {
    let data = [];

    // =========================
    // PENDING
    // =========================

    if (activeTab === "pending") {
      // REMOVE ALREADY APPROVED REQUESTS
      data = pending.filter((item) => {
        if (!item) return false;

        const alreadyApproved = approved.some(
          (a) => a.requestId === item.$id
        );

        return !alreadyApproved;
      });
    }

    // =========================
    // APPROVED
    // =========================

    if (activeTab === "approved") {
      data = approved;
    }

    // =========================
    // REJECTED
    // =========================

    if (activeTab === "rejected") {
      data = rejected;
    }

    // =========================
    // SEARCH FILTER
    // =========================

    return data.filter((item) => {
      if (!item) return false

      const searchText = search.toLowerCase();

      return (
        (item.name || "").toLowerCase().includes(searchText) ||
        (item.email || "").toLowerCase().includes(searchText) ||
        (item.instituteName || "").toLowerCase().includes(searchText) ||
        (item.amcCode || "").toLowerCase().includes(searchText) ||
        (item.atcCode || "").toLowerCase().includes(searchText) ||
        (item.mobile || "").toLowerCase().includes(searchText) ||
        (item.state || "").toLowerCase().includes(searchText) ||
        (item.city || "").toLowerCase().includes(searchText) ||
        (item.pincode || "").toLowerCase().includes(searchText)
      );
    });
  };

  const handleDownload = async () => {
    try {
      const node = document.getElementById("print-area");

      if (!node) {
        alert("ID Card not found");
        return;
      }

      const rect = node.getBoundingClientRect();

      await new Promise(resolve => setTimeout(resolve, 500));

      // ✅ FIX IMAGE ISSUE
      const images = node.querySelectorAll("img");
      for (let img of images) {
        if (!img.src.startsWith("data:")) {
          try {
            const res = await fetch(img.src);
            const blob = await res.blob();

            const base64 = await new Promise((resolve) => {
                const reader = new FileReader();
                reader.onloadend = () => resolve(reader.result);
                reader.readAsDataURL(blob);
            });

            img.src = base64;
          } catch (e) {
            console.log("IMG ERROR:", e);
          }
        }
      }

      const dataUrl = await htmlToImage.toPng(node, {
        quality: 1,
        pixelRatio: 3,
        cacheBust: true,
        width: rect.width,
        height: rect.height,
        style: {
          width: rect.width + "px",
          height: rect.height + "px"
        }
      });

      const link = document.createElement("a");
      link.download = `${selectedFranchise?.name || "id-card"}.png`;
      link.href = dataUrl;
      link.click();
    } catch (err) {
      console.log("DOWNLOAD ERROR:", err);
    }
  };

  const formatDate = (date) => {
    if (!date) return "N/A"

    const d = new Date(date)

    if (isNaN(d.getTime())) return "N/A"

    return d.toLocaleDateString("en-GB") // DD/MM/YYYY
  }

  const getIssueDate = () => {
    return selectedFranchise?.issueDate || selectedFranchise?.$createdAt;
  };

  const getExpiryDate = () => {
    const base = new Date(getIssueDate());
    if (isNaN(base)) return null;

    base.setFullYear(base.getFullYear() + 1);
    return base;
  };

  const toggleStatus = async (req) => {
    try {
      const newStatus = !(req.isActive ?? true);

      await databases.updateDocument(
        DATABASE_ID,
        "franchise_approved",
        req.$id,
        {
          isActive: newStatus
        }
      );

      alert(
        newStatus
          ? "Franchise Activated Successfully"
          : "Franchise Deactivated Successfully"
      );

      fetchAll();
    } catch (error) {
      console.error(error);
      alert("Status update failed");
    }
  };
  if (loading) return <div className="p-10">Loading...</div>

  return (
    <>
      <div className="min-h-screen bg-gray-50 p-4 md:p-6 lg:p-8">

        {/* Header */}
        <h1 className="text-xl md:text-2xl lg:text-3xl font-bold text-gray-800 mb-6 md:mb-8">
          Franchise Dashboard
        </h1>
        <button
          onClick={fetchAll}
          className="bg-blue-600 text-white px-4 py-2 rounded-lg mb-5"
        >
          🔄 Refresh Data
        </button>

        {/* Tabs */}
        <div className="flex flex-wrap gap-3 mb-6">
          <Tab
            label={`Pending (${
            pending.filter((item) => {
              if (!item) return false;

              const alreadyApproved = approved.some(
                (a) => a.requestId === item.$id
              );

              return !alreadyApproved;
            }).length
            })`}
            active={activeTab === 'pending'}
            onClick={() => setActiveTab('pending')}
          />
          <Tab label={`Approved (${approved.length})`} active={activeTab === 'approved'} onClick={() => setActiveTab('approved')} />
          <Tab label={`Rejected (${rejected.length})`} active={activeTab === 'rejected'} onClick={() => setActiveTab('rejected')} />
        </div>

        {/* Search */}
        <div className="mb-8">
          <input
            type="text"
            placeholder="Search by institute, name, ATC/AMC code, mobile, state, city, pincode..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-white border border-gray-200 px-5 py-3 rounded-xl shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
          />
        </div>

        {/* List */}
        <div className="grid gap-6">

          {getCurrentData().length === 0 && (
            <div className="text-center text-gray-500 py-10">
              No records found
            </div>
          )}

          {getCurrentData().map((req) => (
            <div
              key={req.$id}
              className="bg-white border border-gray-200 rounded-xl shadow-sm hover:shadow-md transition p-4 md:p-6 flex flex-col lg:flex-row justify-between gap-4 md:gap-6"
            >

              {/* LEFT */}
              <div className="flex-1 min-w-[250px] space-y-1 text-sm text-gray-700">

                <h3 className="text-lg font-semibold text-gray-900">

                  Institute: {req?.instituteName}
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2">
                  <p><b>Name:</b> {req.name}</p>
                  <p><b>Email:</b> {req.email}</p>
                  <p><b>Password:</b> {req.password}</p>
                  <p><b>Mobile:</b> {req.mobile}</p>
                  <p><b>State:</b> {req.state}</p>
                  <p><b>City:</b> {req.city}</p>
                  <p><b>Pincode:</b> {req.pincode}</p>
                  <p><b>ATC Code:</b> {req.atcCode}</p>
                  <p><b>Address:</b> {req.address}</p>
                  <p><b>Amc Code:</b> {req.amcCode}</p>
                </div>
                {/* Stats */}

                <div className="flex flex-wrap gap-4 mt-4">

                  <span className="bg-blue-100 text-blue-700 px-5 py-3 rounded-xl text-base font-bold shadow-sm">
                    Admissions: {stats[req.email]?.admissions || 0}
                  </span>

                  <span className="bg-purple-100 text-purple-700 px-5 py-3 rounded-xl text-base font-bold shadow-sm">
                    Enquiries: {stats[req.email]?.enquiries || 0}
                  </span>

                  <span className="bg-green-100 text-green-700 px-5 py-3 rounded-xl text-base font-bold shadow-sm">
                    Wallet: ₹{req.wallet || "0.00"}
                  </span>

                  <span className="bg-orange-100 text-orange-700 px-5 py-3 rounded-xl text-base font-bold shadow-sm">
                    Courier Wallet: ₹{req.courierWallet || "0.00"}
                  </span>

                </div>
              </div>
              {/* RIGHT */}
              <div className="w-full lg:w-auto flex flex-wrap items-center gap-3 justify-start lg:justify-end">

                {/* Pending */}
                {activeTab === 'pending' && (
                  <div className="flex flex-wrap gap-2 md:gap-3">

                    <ActionBtn label="Approve" color="green" onClick={() => approveFranchise(req)} />
                    <ActionBtn label="Reject" color="red" onClick={() => rejectFranchise(req)} />
                  </div>
                )}

                {/* Approved */}
                {activeTab === 'approved' && (
                  <div className="flex flex-wrap gap-3 items-center">

                    {req.logo && (
                      <img
                        src={req.logo}
                        className="h-12 w-12 md:h-14 md:w-14 rounded-lg object-cover border"
                      />
                    )}

                    <ActionBtn label="Fix QR" color="purple" onClick={() => fixQR(req)} />
                    <ActionBtn label="Fix User" color="purple" onClick={() => fixUser(req)} />
                    <ActionBtn label="Login" color="blue" onClick={() => loginAsFranchise(req)} />
                    <ActionBtn label="Edit" color="yellow" onClick={() => openEdit(req)} />
                    <ActionBtn
                      label="ATC"
                      color="indigo"
                      onClick={() => req && openIdCard(req)}
                    />
                    <ActionBtn
                      label="Print"
                      color="dark"
                      onClick={() => req && openPrint(req)}
                    />
                    <ActionBtn label="Delete" color="red" onClick={() => deleteFranchise(req)} />
                    <ActionBtn
                      label={req.isActive === false ? "Activate" : "Deactivate"}
                      color={req.isActive === false ? "green" : "red"}
                      onClick={() => toggleStatus(req)}
                    />
                  </div>
                )}

              </div>

            </div>
          ))}

        </div>
      </div>

      {/* ✅ EDIT MODAL */}

      {editing && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-3">

          <div
            key={editing.$id}
            aria-busy={saving}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl bg-white p-4 text-gray-900 shadow-xl md:p-6"
          >
            <fieldset disabled={saving} className="min-w-0 space-y-6">
              <div className="border-b pb-3 text-center">
                <h2 className="text-2xl font-bold">Edit Franchise Details</h2>
                <p className="mt-1 break-all text-xs text-gray-600">
                  Approved document ID: {editing.$id}
                </p>
              </div>

              <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-slate-900">

                <label
                  htmlFor="certificateDesign"
                  className="block text-sm font-semibold"
                >
                  Certificate and Marksheet Design
                </label>

                <select
                  id="certificateDesign"
                  className="mt-2 w-full rounded-lg border border-indigo-200 bg-white p-3"

                  value={
                    editData.certificateDesign || "old"
                  }

                  onChange={(e) =>
                    setEditData({
                      ...editData,
                      certificateDesign: e.target.value
                    })
                  }
                >
                  <option value="old">
                    Old Certificate and Marksheet
                  </option>

                  <option value="new">
                    New Certificate and Marksheet
                  </option>
                </select>

                <p className="mt-2 text-sm text-slate-600">
                  Applies to future approvals, including
                  pending applications, across all four
                  course types. Previously approved
                  documents keep their design.
                </p>

              </div>

              {/* -------- BASIC DETAILS -------- */}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

                <div>
                  <label className="text-sm font-medium">Name</label>
                  <input
                    type="text"
                    value={editData.name || ""}
                    onChange={(e) => setEditData({ ...editData, name: e.target.value })}
                    className="w-full border p-3 rounded-lg"
                  />
                </div>

                <div>
                  <label className="text-sm font-medium">Email</label>
                  <input
                    type="text"
                    value={editData.email || ""}
                    onChange={(e) => setEditData({ ...editData, email: e.target.value })}
                    className="w-full border p-3 rounded-lg"
                  />
                </div>

                <div>
                  <label className="text-sm font-medium">Password</label>
                  <input
                    type="text"
                    value={editData.password || ""}
                    onChange={(e) => setEditData({ ...editData, password: e.target.value })}
                    className="w-full border p-3 rounded-lg"
                  />
                </div>

                <div>
                  <label className="text-sm font-medium">Mobile</label>
                  <input
                    type="text"
                    value={editData.mobile || ""}
                    onChange={(e) => setEditData({ ...editData, mobile: e.target.value })}
                    className="w-full border p-3 rounded-lg"
                  />
                </div>
                <div>
                  <label className="text-sm font-medium">Select Plan</label>
                  <select
                    value={editData.plan || ""}
                    onChange={(e) =>
                      setEditData({ ...editData, plan: e.target.value })
                    }
                    className="w-full border p-3 rounded-lg"
                  >
                    <option value="">--Select Plan--</option>

                    {plans.map((plan) => (
                      <option key={plan.$id} value={plan.name}>
                        {plan.name} (₹{plan.amount})
                      </option>
                    ))}
                  </select>
                </div>
                <input
                  type="text"
                  placeholder="Custom Plan Name"
                  value={editData.newPlanName || ""}
                  onChange={(e) =>
                    setEditData({ ...editData, newPlanName: e.target.value })
                  }
                  className="w-full border p-3 rounded-lg"
                />

                <input
                  type="number"
                  placeholder="Custom Plan Amount"
                  value={editData.newPlanAmount || ""}
                  onChange={(e) =>
                    setEditData({ ...editData, newPlanAmount: e.target.value })
                  }
                  className="w-full border p-3 rounded-lg mt-2"
                />

                <div>
                  <label className="text-sm font-medium">State</label>
                  <input
                    type="text"
                    value={editData.state || ""}
                    onChange={(e) => setEditData({ ...editData, state: e.target.value })}
                    className="w-full border p-3 rounded-lg"
                  />
                </div>

                <div>
                  <label className="text-sm font-medium">City</label>

                  <input
                    type="text"
                    value={editData.city || ""}
                    onChange={(e) => setEditData({ ...editData, city: e.target.value })}
                    className="w-full border p-3 rounded-lg"
                  />
                </div>

                <div>
                  <label className="text-sm font-medium">Pincode</label>
                  <input
                    type="text"
                    value={editData.pincode || ""}
                    onChange={(e) => setEditData({ ...editData, pincode: e.target.value })}
                    className="w-full border p-3 rounded-lg"
                  />
                </div>

                <div>
                  <label className="text-sm font-medium">Institute</label>
                  <input
                    type="text"
                    value={editData.instituteName || ""}
                    onChange={(e) => setEditData({ ...editData, instituteName: e.target.value })}
                    className="w-full border p-3 rounded-lg"
                  />
                </div>

                <div>
                  <label className="text-sm font-medium">ATC Code</label>
                  <input
                    type="text"
                    value={editData.atcCode || ""}
                    onChange={(e) => setEditData({ ...editData, atcCode: e.target.value })}
                    className="w-full border p-3 rounded-lg"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="text-sm font-medium">Address</label>
                  <textarea
                    value={editData.address || ""}
                    onChange={(e) => setEditData({ ...editData, address: e.target.value })}
                    className="w-full border p-3 rounded-lg"
                    rows={3}
                  />
                </div>

              </div>

              <div className="space-y-3 border-t pt-4">
                <h3 className="font-semibold text-gray-700">Upload Documents</h3>
                <p className="text-sm text-gray-600">
                  Choose only the images you want to replace. Other images will stay unchanged.
                </p>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {[
                    ["ownerPhoto", "Owner Photo", setPhotoFile],
                    ["logo", "Logo", setLogoFile],
                    ["certificateLogo", "Certificate Logo", setCertificateLogoFile],
                    ["signature", "Signature", setSignatureFile],
                  ].map(([field, label, onFile]) => (
                  <ImageUpload
                    key={field}
                    field={field}
                    label={label}
                    savedUrl={editing[field]}
                    onFile={onFile}
                  />
                  ))}
                </div>
              </div>

              {/* -------- DATE SECTION -------- */}

              <div className="border-t pt-4 grid grid-cols-2 gap-4">

                <div>
                  <label className="text-sm font-medium">Verification Date</label>
                  <input
                    type="date"
                    value={editData.verificationDate || ""}
                    onChange={(e) => setEditData({ ...editData, verificationDate: e.target.value })}
                    className="w-full border p-3 rounded-lg"
                  />
                </div>

                <div>
                  <label className="text-sm font-medium">Expire Date</label>
                  <input
                    type="date"
                    value={editData.expireDate || ""}
                    onChange={(e) => setEditData({ ...editData, expireDate: e.target.value })}
                    className="w-full border p-3 rounded-lg"
                  />
                </div>

              </div>

              <div className="flex justify-end gap-4 border-t pt-4">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="rounded-lg bg-gray-200 px-5 py-2 disabled:opacity-60"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={saveEdit}
                  className="rounded-lg bg-green-700 px-5 py-2 text-white disabled:opacity-60"
                >
                  {saving ? "Saving…" : "Save Changes"}
                </button>
              </div>
            </fieldset>
          </div>
        </div>
      )}

      {showIdCard && selectedFranchise && (
        <div className="fixed inset-0 bg-black bg-opacity-60 flex justify-center items-start overflow-y-auto z-50 p-6">

          <div className="bg-white p-4 md:p-6 relative max-w-full overflow-auto">

            <button
              onClick={() => setShowIdCard(false)}
              className="absolute top-2 right-3 text-xl"

            >
              ✖
            </button>

            {/* PRINT AREA */}
            <div id="print-area" style={{ width: "800px", position: "relative" }}>

              {/* Background Image */}
              <img
                src="/ATC.jpeg"
                alt="certificate"
                className="w-full"
              />
              <img
                src={selectedFranchise?.qrCode}
                className="absolute top-[555px] left-[100px] w-[100px]"
              />
              {/* ----------- DYNAMIC TEXT ----------- */}

              {/* Institute Name (RED CENTER) */}

              <div className="absolute top-[480px] left-0 w-full flex justify-center px-20">
                <h1 className="text-red-600 text-2xl font-bold text-center break-words leading-tight max-w-[650px]">
                  {selectedFranchise?.instituteName}
                </h1>
              </div>

              {/* ATC Code */}
              <div className="absolute top-[620px] left-[304px] font-bold">
                ATC Code: {selectedFranchise?.atcCode}
              </div>

              {/* Owner Name */}
              <div className="absolute top-[590px] w-full text-center font-semibold">
                Applicant Name :  {selectedFranchise?.name}
              </div>

              {/* Address */}
              <div className="absolute top-[540px] w-full text-center text-sm px-20 font-semibold">
                {selectedFranchise?.address}  {selectedFranchise?.city}, {selectedFranchise?.state} - {selectedFranchise?.pincode}
              </div>

              {/* Issue Date */}
              <div className="absolute bottom-[90px] left-[330px] text-xs font-semibold">
                Issue Date: {formatDate(getIssueDate())}
              </div>

              {/* Expiry Date */}
              <div className="absolute bottom-[70px] left-[330px] text-xs font-semibold">
                Expiry Date: {formatDate(getExpiryDate())}
              </div>

            </div>

            {/* PRINT BUTTON */}
            <button
              onClick={handleDownload}
              className="bg-green-600 text-white px-6 py-2 mb-6 ml-4"
            >
              Download Certificate
            </button>

          </div>

        </div>
      )}

      {showPrint && selectedFranchise && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex justify-center items-center z-50">

          <div className="bg-white p-6 w-[600px] relative">

            <button
              onClick={() => setShowPrint(false)}
              className="absolute top-2 right-3 text-xl"
            >
              ✖
            </button>

            <div className="space-y-2">

              <p><strong>To,</strong></p>

              <p><strong>ATC Code:</strong> {selectedFranchise?.atcCode}</p>

              <h2 className="font-bold text-lg">
                {selectedFranchise?.instituteName}
              </h2>
              <p>{selectedFranchise?.name}</p>

              <p>{selectedFranchise?.address}</p>

              <p>Mobile: {selectedFranchise?.mobile}</p>

              <p>
                {selectedFranchise?.city}, {selectedFranchise?.state} - {selectedFranchise?.pincode}
              </p>

            </div>

            <button
              onClick={() => window.print()}
              className="mt-4 bg-black text-white px-4 py-2"
            >
              Print
            </button>

          </div>

        </div>
      )}

    </>

  )
}

function ActionBtn({ label, color, onClick }) {
  const colors = {
    blue: "from-blue-500 to-cyan-500",
    green: "from-green-500 to-emerald-500",
    red: "from-red-500 to-pink-500",
    yellow: "from-yellow-400 to-orange-500",
    purple: "from-purple-500 to-indigo-500",
    indigo: "from-indigo-500 to-purple-600",
    dark: "from-gray-700 to-gray-900",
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
function Tab({ label, active, onClick }) {
  return (
    <button
      onClick={onClick}
      className={`px-5 py-2 rounded-full text-sm font-semibold transition
        ${active
          ? 'bg-blue-600 text-white shadow'
          : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-100'}
      `}
    >
      {label}
    </button>
  )
}