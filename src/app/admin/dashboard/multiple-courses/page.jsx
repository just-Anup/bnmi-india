'use client'

import { useState, useEffect } from 'react'
import { databases, ID } from '@/lib/appwrite'
import { Query } from 'appwrite'

const DATABASE_ID =
    process.env.NEXT_PUBLIC_APPWRITE_DATABASE_ID

const COURSE_COLLECTION = "courses_master_multiple"
const SUBJECT_COLLECTION = "subjects_master"

const PAGE_SIZE = 100

// ================= EMPTY SUBJECT =================

const emptySubject = () => ({
    id: null,
    name: "",
    original: ""
})

// ================= FETCH ALL DOCUMENTS =================

async function fetchAllDocuments(collectionId, queries = []) {

    let allDocuments = []
    let cursor = null

    while (true) {

        const currentQueries = [
            ...queries,
            Query.limit(PAGE_SIZE)
        ]

        if (cursor) {
            currentQueries.push(
                Query.cursorAfter(cursor)
            )
        }

        const response = await databases.listDocuments(
            DATABASE_ID,
            collectionId,
            currentQueries
        )

        allDocuments.push(...response.documents)

        if (response.documents.length < PAGE_SIZE) {
            break
        }

        cursor =
            response.documents[
                response.documents.length - 1
            ].$id
    }

    return allDocuments
}

export default function CMS() {

    // ================= STATES =================

    const [courseCode, setCourseCode] = useState("")
    const [courseTitle, setCourseTitle] = useState("")
    const [award, setAward] = useState("")
    const [customAward, setCustomAward] = useState("")
    const [duration, setDuration] = useState("")
    const [examFees, setExamFees] = useState("")

    const [subjects, setSubjects] = useState([
        emptySubject()
    ])

    const [courses, setCourses] = useState([])

    const [editId, setEditId] = useState(null)
    const [isEditing, setIsEditing] = useState(false)

    const [deletedSubjects, setDeletedSubjects] =
        useState([])

    const [loading, setLoading] = useState(false)
    const [saving, setSaving] = useState(false)

    // ================= AWARD LIST =================

    const awardList = [
        "CERTIFICATE",
        "DIPLOMA",
        "ADVANCED CERTIFICATE",
        "ADVANCED DIPLOMA",
        "MASTER DIPLOMA",
        "CERTIFICATE IN POST GRADUATE DIPLOMA",
        "PROFESSIONAL DIPLOMA",
        "ALL INDIA CERTIFICATE",
        "MASTER CERTIFICATE",
        "CERTIFICATE BASIC DIPLOMA",
        "ADVANCED",
        "CERTIFICATE IN PROFESSIONAL DIPLOMA",
        "POST GRADUATE",
        "POST GRADUATE DIPLOMA",
        "BASIC",
        "CERTIFICATE COURSE",
        "CERTIFICATION",
        "PRE-VOCATIONAL COURSE",
        "PERSONAL"
    ]

    // ================= ADD SUBJECT =================

    const addSubjectField = () => {

        setSubjects((prev) => [
            ...prev,
            emptySubject()
        ])

    }

    // ================= CHANGE SUBJECT =================

    const changeSubject = (index, value) => {

        setSubjects((prev) =>
            prev.map((subject, i) =>
                i === index
                    ? {
                        ...subject,
                        name: value
                    }
                    : subject
            )
        )

    }

    // ================= REMOVE SUBJECT =================

    const removeSubject = (index) => {

        const selectedSubject = subjects[index]

        if (selectedSubject.id) {

            const confirmed = window.confirm(
                `Remove "${selectedSubject.name}"? ` +
                "It will be deleted from the database when you update the course."
            )

            if (!confirmed) return

            setDeletedSubjects((prev) => [
                ...prev,
                selectedSubject.id
            ])
        }

        const updatedSubjects = subjects.filter(
            (_, i) => i !== index
        )

        setSubjects(
            updatedSubjects.length
                ? updatedSubjects
                : [emptySubject()]
        )

    }

    // ================= FETCH ALL COURSES =================

    const fetchCourses = async () => {

        try {

            const documents = await fetchAllDocuments(
                COURSE_COLLECTION,
                [
                    Query.orderDesc("courseCode")
                ]
            )

            setCourses(documents)

        } catch (err) {

            console.error("Fetch Courses Error:", err)

            alert(
                err.message || "Failed to load courses"
            )

        }

    }

    useEffect(() => {

        fetchCourses()

    }, [])

    // ================= RESET FORM =================

    const resetForm = () => {

        setCourseCode("")
        setCourseTitle("")
        setAward("")
        setCustomAward("")
        setDuration("")
        setExamFees("")

        setSubjects([emptySubject()])

        setDeletedSubjects([])

        setIsEditing(false)
        setEditId(null)

    }

    // ================= EDIT COURSE =================

    const editCourse = async (course) => {

        if (loading || saving) return

        try {

            setLoading(true)

            // FETCH ALL SUBJECTS WITHOUT 25 LIMIT

            const subjectDocuments =
                await fetchAllDocuments(
                    SUBJECT_COLLECTION,
                    [
                        Query.equal(
                            "courseCode",
                            course.courseCode
                        )
                    ]
                )

            // KEEP ORIGINAL DOCUMENT ID

            const subjectData = subjectDocuments.map(
                (subject) => ({
                    id: subject.$id,
                    name: subject.subjectName || "",
                    original: subject.subjectName || ""
                })
            )

            setIsEditing(true)
            setEditId(course.$id)

            setCourseCode(course.courseCode)

            // REMOVE AWARD PREFIX FROM COURSE NAME

            let cleanedName = course.courseName || ""

            const prefix = `${course.award} IN `

            if (
                course.award &&
                cleanedName.startsWith(prefix)
            ) {
                cleanedName = cleanedName.slice(
                    prefix.length
                )
            }

            setCourseTitle(cleanedName)

            // HANDLE CUSTOM AWARD

            if (awardList.includes(course.award)) {

                setAward(course.award)
                setCustomAward("")

            } else {

                setAward("OTHER")
                setCustomAward(course.award || "")

            }

            setDuration(course.duration || "")

            setExamFees(course.examFees ?? "")

            setSubjects(
                subjectData.length
                    ? subjectData
                    : [emptySubject()]
            )

            setDeletedSubjects([])

            window.scrollTo({
                top: 0,
                behavior: "smooth"
            })

        } catch (err) {

            console.error("Edit Course Error:", err)

            alert(
                err.message || "Failed To Load Course"
            )

        } finally {

            setLoading(false)

        }

    }

    // ================= SAVE / UPDATE COURSE =================

    const saveCourse = async () => {

        if (saving || loading) return

        const finalAward =
            award === "OTHER"
                ? customAward.trim()
                : award

        const finalCourseCode =
            isEditing ? courseCode : courseCode.trim()

        if (
            !finalCourseCode ||
            !courseTitle.trim() ||
            !finalAward ||
            !duration.trim()
        ) {

            alert("Please fill all required course fields")
            return

        }

        // PREVENT ACCIDENTAL BLANK EXISTING SUBJECT

        const blankExistingSubject = subjects.some(
            (subject) =>
                subject.id && !subject.name.trim()
        )

        if (blankExistingSubject) {

            alert(
                "An existing subject is empty. " +
                "Enter a subject name or use the Remove button."
            )

            return

        }

        if (
            !Number.isFinite(Number(examFees)) ||
            Number(examFees) < 0
        ) {

            alert("Please enter valid exam fees")
            return

        }

        try {

            setSaving(true)

            const courseName =
                `${finalAward} IN ${courseTitle.trim()}`

            const courseData = {
                courseCode: finalCourseCode,
                courseName,
                duration: duration.trim(),
                award: finalAward,
                examFees: Number(examFees)
            }

            // ================= UPDATE EXISTING COURSE =================

            if (isEditing) {

                await databases.updateDocument(
                    DATABASE_ID,
                    COURSE_COLLECTION,
                    editId,
                    courseData
                )

            }

            // ================= CREATE NEW COURSE =================

            else {

                // CHECK DUPLICATE COURSE CODE

                const existingCourse =
                    await databases.listDocuments(
                        DATABASE_ID,
                        COURSE_COLLECTION,
                        [
                            Query.equal(
                                "courseCode",
                                finalCourseCode
                            ),
                            Query.limit(1)
                        ]
                    )

                if (existingCourse.documents.length > 0) {

                    alert("This course code already exists")
                    return

                }

                const createdCourse =
                    await databases.createDocument(
                        DATABASE_ID,
                        COURSE_COLLECTION,
                        ID.unique(),
                        {
                            ...courseData,
                            status: "Active"
                        }
                    )

                // KEEP CREATED ID IF SUBJECT SAVING FAILS

                setEditId(createdCourse.$id)
                setIsEditing(true)
                setCourseCode(finalCourseCode)

            }

            // ================= SAVE ALL SUBJECTS =================

            for (let i = 0; i < subjects.length; i++) {

                const subject = subjects[i]

                const subjectName = subject.name.trim()

                if (!subjectName) continue

                // ================= UPDATE EXISTING SUBJECT =================

                if (subject.id) {

                    // ONLY UPDATE CHANGED SUBJECTS

                    if (subjectName !== subject.original) {

                        const updatedSubject =
                            await databases.updateDocument(
                                DATABASE_ID,
                                SUBJECT_COLLECTION,
                                subject.id,
                                {
                                    subjectName
                                }
                            )

                        setSubjects((prev) =>
                            prev.map((item, index) =>
                                index === i
                                    ? {
                                        id: updatedSubject.$id,
                                        name: updatedSubject.subjectName,
                                        original: updatedSubject.subjectName
                                    }
                                    : item
                            )
                        )

                    }

                }

                // ================= CREATE NEW SUBJECT =================

                else {

                    const newSubject =
                        await databases.createDocument(
                            DATABASE_ID,
                            SUBJECT_COLLECTION,
                            ID.unique(),
                            {
                                courseCode: finalCourseCode,
                                subjectName
                            }
                        )

                    // STORE NEW ID TO AVOID DUPLICATES ON RETRY

                    setSubjects((prev) =>
                        prev.map((item, index) =>
                            index === i
                                ? {
                                    id: newSubject.$id,
                                    name: newSubject.subjectName,
                                    original: newSubject.subjectName
                                }
                                : item
                        )
                    )

                }

            }

            // ================= DELETE REMOVED SUBJECTS =================

            for (const subjectId of deletedSubjects) {

                await databases.deleteDocument(
                    DATABASE_ID,
                    SUBJECT_COLLECTION,
                    subjectId
                )

                setDeletedSubjects((prev) =>
                    prev.filter((id) => id !== subjectId)
                )

            }

            // ================= SUCCESS =================

            alert(
                isEditing
                    ? "Course and Subjects Updated Successfully"
                    : "Course and Subjects Added Successfully"
            )

            resetForm()

            await fetchCourses()

        } catch (err) {

            console.error("Save Course Error:", err)

            alert(
                "Could not complete saving.\n\n" +
                (err.message || "Something went wrong") +
                "\n\nSome changes may already be saved. " +
                "Please retry without refreshing the page."
            )

        } finally {

            setSaving(false)

        }

    }

    // ================= DELETE COURSE =================

    const deleteCourse = async (id) => {

        if (saving || loading) return

        const confirmed = window.confirm(
            "Are you sure you want to delete this course?"
        )

        if (!confirmed) return

        try {

            setLoading(true)

            await databases.deleteDocument(
                DATABASE_ID,
                COURSE_COLLECTION,
                id
            )

            if (editId === id) {
                resetForm()
            }

            await fetchCourses()

            alert("Course Deleted Successfully")

        } catch (err) {

            console.error("Delete Course Error:", err)

            alert(
                err.message || "Failed to delete course"
            )

        } finally {

            setLoading(false)

        }

    }

    // ================= TOTAL SUBJECTS =================

    const totalSubjects = subjects.filter(
        (subject) => subject.name.trim() !== ""
    ).length

    // ================= UI =================

    return (

        <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 p-4 md:p-10">

            <div className="max-w-3xl mx-auto">

                {/* FORM CARD */}

                <div className="bg-white shadow-2xl rounded-2xl p-5 md:p-8">

                    <h1 className="text-3xl font-bold mb-2 text-gray-800">
                        📚 Multiple Course CMS
                    </h1>

                    <p className="text-gray-500 mb-6">
                        Create courses with subjects and certification
                    </p>

                    {/* EDIT MODE */}

                    {isEditing && (

                        <div className="mb-6 rounded-xl border border-blue-200 bg-blue-50 p-4">

                            <p className="font-semibold text-blue-700">
                                ✏️ Editing Course
                            </p>

                            <p className="text-sm text-blue-600 mt-1">
                                Course Code: {courseCode}
                            </p>

                            <p className="text-sm text-blue-600 mt-1">
                                Total Subjects: {totalSubjects}
                            </p>

                        </div>

                    )}

                    {/* LOADING MESSAGE */}

                    {loading && (

                        <div className="mb-5 rounded-lg bg-yellow-50 p-4 text-yellow-700 font-medium animate-pulse">
                            Please wait, loading data...
                        </div>

                    )}

                    <fieldset disabled={loading || saving}>

                        <div className="space-y-4">

                            {/* COURSE CODE */}

                            <input
                                placeholder="Course Code"
                                value={courseCode}
                                readOnly={isEditing}
                                onChange={(e) =>
                                    setCourseCode(e.target.value)
                                }
                                className={`w-full border p-3 rounded-lg focus:ring-2 focus:ring-blue-500 ${
                                    isEditing
                                        ? "bg-gray-100 cursor-not-allowed"
                                        : ""
                                }`}
                            />

                            {/* AWARD */}

                            <select
                                value={award}
                                onChange={(e) =>
                                    setAward(e.target.value)
                                }
                                className="w-full border p-3 rounded-lg focus:ring-2 focus:ring-blue-500"
                            >

                                <option value="">
                                    -- Select Award --
                                </option>

                                {awardList.map((a, i) => (

                                    <option key={i} value={a}>
                                        {a}
                                    </option>

                                ))}

                                <option value="OTHER">
                                    Other
                                </option>

                            </select>

                            {/* CUSTOM AWARD */}

                            {award === "OTHER" && (

                                <input
                                    placeholder="Enter New Award"
                                    value={customAward}
                                    onChange={(e) =>
                                        setCustomAward(e.target.value)
                                    }
                                    className="w-full border p-3 rounded-lg"
                                />

                            )}

                            {/* COURSE NAME */}

                            <input
                                placeholder="Course Name"
                                value={courseTitle}
                                onChange={(e) =>
                                    setCourseTitle(e.target.value)
                                }
                                className="w-full border p-3 rounded-lg"
                            />

                            {/* DURATION */}

                            <input
                                placeholder="Duration (Example: 6 Months)"
                                value={duration}
                                onChange={(e) =>
                                    setDuration(e.target.value)
                                }
                                className="w-full border p-3 rounded-lg"
                            />

                            {/* EXAM FEES */}

                            <input
                                placeholder="Exam Fees"
                                type="number"
                                min="0"
                                value={examFees}
                                onChange={(e) =>
                                    setExamFees(e.target.value)
                                }
                                className="w-full border p-3 rounded-lg"
                            />

                        </div>

                        {/* SUBJECTS */}

                        <div className="mt-6">

                            <div className="flex items-center justify-between mb-4">

                                <h2 className="font-semibold text-lg">
                                    📖 Subjects
                                </h2>

                                <span className="bg-blue-100 text-blue-700 px-4 py-1.5 rounded-full text-sm font-semibold">
                                    Total: {totalSubjects}
                                </span>

                            </div>

                            <div className="space-y-3">

                                {subjects.map((sub, index) => (

                                    <div
                                        key={sub.id || `new-${index}`}
                                        className="flex items-center gap-3"
                                    >

                                        {/* SUBJECT NUMBER */}

                                        <div className="flex items-center justify-center min-w-10 h-10 bg-indigo-100 text-indigo-700 rounded-lg font-semibold">

                                            {index + 1}

                                        </div>

                                        {/* SUBJECT INPUT */}

                                        <input
                                            placeholder={`Subject ${index + 1}`}
                                            value={sub.name}
                                            onChange={(e) =>
                                                changeSubject(
                                                    index,
                                                    e.target.value
                                                )
                                            }
                                            className={`flex-1 min-w-0 border p-3 rounded-lg outline-none focus:ring-2 focus:ring-blue-500 transition-all ${
                                                sub.id &&
                                                sub.name !== sub.original
                                                    ? "border-orange-400 bg-orange-50"
                                                    : "border-gray-300"
                                            }`}
                                        />

                                        {/* REMOVE BUTTON */}

                                        <button
                                            type="button"
                                            onClick={() =>
                                                removeSubject(index)
                                            }
                                            className="bg-red-50 text-red-600 hover:bg-red-600 hover:text-white px-3 py-3 rounded-lg transition-all duration-200"
                                        >
                                            Remove
                                        </button>

                                    </div>

                                ))}

                            </div>

                            {/* ADD SUBJECT */}

                            <button
                                type="button"
                                onClick={addSubjectField}
                                className="mt-4 bg-green-600 hover:bg-green-700 text-white px-5 py-2.5 rounded-lg transition-all duration-200"
                            >
                                + Add Subject
                            </button>

                            {/* DELETED SUBJECT COUNT */}

                            {deletedSubjects.length > 0 && (

                                <p className="text-red-600 text-sm mt-3 font-medium">
                                    {deletedSubjects.length} subject(s)
                                    will be removed after updating.
                                </p>

                            )}

                        </div>

                        {/* SAVE BUTTON */}

                        <button
                            type="button"
                            onClick={saveCourse}
                            disabled={saving || loading}
                            className="mt-6 w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white py-3 rounded-lg text-lg font-semibold transition-all duration-200"
                        >

                            {saving
                                ? "Saving, Please Wait..."
                                : isEditing
                                    ? "✏️ Update Course"
                                    : "🚀 Save Course"
                            }

                        </button>

                        {/* CANCEL EDIT */}

                        {isEditing && (

                            <button
                                type="button"
                                onClick={resetForm}
                                className="mt-3 w-full bg-gray-200 hover:bg-gray-300 text-gray-700 py-3 rounded-lg font-semibold transition-all duration-200"
                            >
                                Cancel Edit
                            </button>

                        )}

                    </fieldset>

                </div>

                {/* COURSE LIST */}

                <div className="mt-10 bg-white shadow-xl rounded-2xl p-6">

                    <div className="flex justify-between items-center mb-4">

                        <h2 className="text-xl font-semibold">
                            📋 All Courses
                        </h2>

                        <span className="bg-indigo-100 text-indigo-700 px-4 py-1 rounded-full text-sm font-semibold">
                            {courses.length} Courses
                        </span>

                    </div>

                    <div className="overflow-x-auto">

                        <table className="w-full border">

                            <thead className="bg-gray-100">

                                <tr>

                                    <th className="p-3 border">
                                        Code
                                    </th>

                                    <th className="p-3 border">
                                        Course Name
                                    </th>

                                    <th className="p-3 border">
                                        Duration
                                    </th>

                                    <th className="p-3 border">
                                        Action
                                    </th>

                                </tr>

                            </thead>

                            <tbody>

                                {courses.map((course) => (

                                    <tr
                                        key={course.$id}
                                        className={`transition-colors ${
                                            editId === course.$id
                                                ? "bg-blue-50"
                                                : "hover:bg-gray-50"
                                        }`}
                                    >

                                        <td className="p-3 border">
                                            {course.courseCode}
                                        </td>

                                        <td className="p-3 border">
                                            {course.courseName}
                                        </td>

                                        <td className="p-3 border">
                                            {course.duration}
                                        </td>

                                        <td className="p-3 border">

                                            <div className="flex gap-2">

                                                <button
                                                    type="button"
                                                    disabled={loading || saving}
                                                    onClick={() =>
                                                        editCourse(course)
                                                    }
                                                    className="bg-yellow-500 hover:bg-yellow-600 disabled:opacity-50 text-white px-3 py-1.5 rounded-lg transition-all"
                                                >
                                                    Edit
                                                </button>

                                                <button
                                                    type="button"
                                                    disabled={loading || saving}
                                                    onClick={() =>
                                                        deleteCourse(course.$id)
                                                    }
                                                    className="bg-red-500 hover:bg-red-600 disabled:opacity-50 text-white px-3 py-1.5 rounded-lg transition-all"
                                                >
                                                    Delete
                                                </button>

                                            </div>

                                        </td>

                                    </tr>

                                ))}

                            </tbody>

                        </table>

                    </div>

                </div>

            </div>

        </div>

    )

}