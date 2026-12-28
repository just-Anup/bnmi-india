import {
  createHash,
  randomInt,
  randomUUID,
} from "node:crypto";

import {
  Permission,
  Role,
  Query,
} from "node-appwrite";

import {
  normalize,
  score,
  subjects,
  summary,
  types,
  validate,
} from "./exam-rules.mjs";

// ==========================================
// APPWRITE COLLECTIONS
// ==========================================

export const PRIVATE = "bnmi_exam_private";

const ADM = "student_admissions";
const RESULTS = "exam_results";
const SUBJECT = "student_subject_results";
const CERT = "certificates";

// ==========================================
// DOCUMENT ID GENERATOR
// ==========================================

export const key = (prefix, ...values) =>
  prefix +
  createHash("sha256")
    .update(JSON.stringify(values))
    .digest("hex")
    .slice(0, 30);

// ==========================================
// QUESTION PAPER IDENTIFIER
// ==========================================

const slot = (student) =>
  key(
    "slot",
    student.courseType,
    normalize(student.courseName)
  );

// ==========================================
// PRIVATE DATA HELPERS
// ==========================================

const encode = (value, due = 0) => ({
  payload: JSON.stringify(value),
  due,
});

const unpack = (document) =>
  document
    ? JSON.parse(document.payload)
    : null;

// ==========================================
// ERROR HANDLING
// ==========================================

export class ExamError extends Error {}

function check(test, message) {
  if (!test) {
    throw new ExamError(message);
  }
}

// ==========================================
// APPWRITE TRANSACTION
// ==========================================

async function transaction(db, databaseId, fn) {
  const { $id: transactionId } =
    await db.createTransaction({
      ttl: 60,
    });

  const args = (collectionId, documentId) => ({
    databaseId,
    collectionId,
    documentId,
    transactionId,
  });

  let dirty = false;

  const store = {

    // READ DOCUMENT

    async read(collectionId, id) {
      try {
        return await db.getDocument(
          args(collectionId, id)
        );
      } catch (error) {
        if (error.code === 404) return null;

        throw error;
      }
    },

    // SEARCH DOCUMENTS

    async find(collectionId, field, id) {
      const result = await db.listDocuments({
        databaseId,
        collectionId,
        transactionId,

        queries: [
          Query.equal(field, id),
          Query.limit(2),
        ],
      });

      return result.documents;
    },

    // CREATE DOCUMENT

    add(collectionId, id, data, viewer) {
      dirty = true;

      const permissions =
        collectionId === PRIVATE
          ? []
          : [
              ...new Set(
                [
                  viewer || data.createdById,
                  process.env.APPWRITE_EXAM_ADMIN_ID,
                ].filter(Boolean)
              ),
            ].map((userId) =>
              Permission.read(Role.user(userId))
            );

      return db.createDocument({
        ...args(collectionId, id),
        data,
        permissions,
      });
    },

    // UPDATE DOCUMENT

    edit(collectionId, id, data) {
      dirty = true;

      return db.updateDocument({
        ...args(collectionId, id),
        data,
      });
    },

    // DELETE DOCUMENT

    del(collectionId, id) {
      dirty = true;

      return db.deleteDocument(
        args(collectionId, id)
      );
    },
  };

  try {
    const result = await fn(store);

    await db.updateTransaction({
      transactionId,

      ...(dirty
        ? { commit: true }
        : { rollback: true }),
    });

    return result;

  } catch (error) {

    await db.updateTransaction({
      transactionId,
      rollback: true,
    }).catch(() => {});

    throw error;
  }
}

// ==========================================
// SHUFFLE QUESTIONS
// ==========================================

function shuffle(list) {
  const output = [...list];

  for (
    let i = output.length - 1;
    i > 0;
    i--
  ) {
    const j = randomInt(i + 1);

    [output[i], output[j]] = [
      output[j],
      output[i],
    ];
  }

  return output;
}

// ==========================================
// ADMIN QUESTION PAPER MANAGEMENT
// ==========================================

export async function publish(
  db,
  databaseId,
  body
) {
  check(
    types.includes(body.courseType) &&
      normalize(body.courseName),

    "Select the course."
  );

  const id = slot(body);

  let questions;

  // VALIDATE QUESTION PAPER

  if (body.action === "publish") {
    try {
      questions = validate(body.rows);

    } catch (error) {
      throw new ExamError(error.message);
    }

    check(
      JSON.stringify(questions).length < 480000,

      "Shorten the questions and options."
    );
  }

  return transaction(
    db,
    databaseId,
    async (t) => {

      const current = unpack(
        await t.read(PRIVATE, id)
      );

      // LOAD PUBLISHED PAPER

      if (body.action === "inspect") {

        return {
          paper: current
            ? unpack(
                await t.read(
                  PRIVATE,
                  current.version
                )
              )
            : null,
        };
      }

      // RETIRE PAPER

      if (body.action === "retire") {

        check(
          current?.version &&
            current.version === body.version,

          "Reload the current paper."
        );

        await t.del(PRIVATE, id);

        return {
          removed: true,
        };
      }

      // PREVENT ACCIDENTAL REPLACEMENT

      check(
        questions &&
          (
            !current ||
            current.version === body.version
          ),

        "Load and review the existing paper before replacing it."
      );

      const version = key(
        "paper",
        id,
        questions
      );

      const existing = await t.read(
        PRIVATE,
        version
      );

      if (!existing) {

        await t.add(
          PRIVATE,
          version,

          encode({
            version,
            questions,
          })
        );
      }

      await t[current ? "edit" : "add"](
        PRIVATE,
        id,
        encode({ version })
      );

      return {
        version,
      };
    }
  );
}

// ==========================================
// SAVE FINAL EXAMINATION RESULT
// ==========================================

async function record(t, student, attempt) {

  const id = student.$id;

  const resultId = key("onx", id);

  check(
    Array.isArray(attempt.rows) &&
      attempt.rows.length > 0,

    "No examination marks found."
  );

  // FORCE INTEGER MARKS

  const rows = attempt.rows.map((row) => {

    const total = row.total;

    check(
      Number.isInteger(total) &&
        total >= 0 &&
        total <= 100,

      "Invalid total examination marks."
    );

    const objective = Math.floor(total / 2);

    const practical = total - objective;

    check(
      Number.isInteger(objective) &&
        Number.isInteger(practical) &&
        objective >= 0 &&
        objective <= 50 &&
        practical >= 0 &&
        practical <= 50,

      "Invalid objective or practical marks."
    );

    return {
      subject: String(
        row.subject ||
        student.courseName ||
        "Course"
      ).trim(),

      objective,
      practical,
      total,
    };
  });

  attempt.rows = rows;

  // PREVENT DUPLICATE RESULTS

  const existing = await t.find(
    RESULTS,
    "studentId",
    id
  );

  check(
    !existing.length,

    "An existing result needs institute review."
  );

  const createdAt = new Date().toISOString();

  // SAVE SUBJECT-WISE MARKS

  for (let i = 0; i < rows.length; i++) {

    const row = rows[i];

    const subjectData = {
      studentId: id,
      semesterNumber: 1,
      subject: row.subject,
      objective: row.objective,
      practical: row.practical,
      total: row.total,
      courseType: student.courseType,
      createdAt,
    };

    if (
      process.env.NODE_ENV === "development"
    ) {
      console.log(
        "BNMI SUBJECT MARKS CHECK",
        {
          objectiveInteger:
            Number.isInteger(row.objective),

          practicalInteger:
            Number.isInteger(row.practical),

          totalInteger:
            Number.isInteger(row.total),
        }
      );
    }

    await t.add(
      SUBJECT,
      key("ons", id, i),
      subjectData,
      student.createdById
    );
  }

  // FINAL RESULT

  const totals = summary(rows);

  const resultData = {
    studentId: id,

    studentName:
      student.studentName || "",

    course:
      student.courseName || "",

    photoId:
      student.photoId || "",

    subjects:
      rows.map((row) => row.subject).join(", "),

    semesterNumber: 1,

    status: "draft",

    certificateApplied: false,

    courseCode:
      student.courseCode || "",

    courseType:
      student.courseType,

    marksArray:
      JSON.stringify(rows),

    totalMarks:
      totals.totalMarks,

    percentage:
      totals.percentage,

    grade:
      totals.grade,

    franchiseId:
      student.franchiseId || "",

    instituteName:
      student.instituteName || "",

    createdById:
      student.createdById,

    createdAt,
  };

  await t.add(
    RESULTS,
    resultId,
    resultData
  );

  await t.edit(
    ADM,
    id,
    {
      examSubmitted: true,
      onlineExamStarted: false,
    }
  );

  attempt.done = true;

  attempt.finished =
    new Date().toISOString();
}

// ==========================================
// BNMI ADMIN CERTIFICATE APPROVAL
// ==========================================

export function decide(
  db,
  databaseId,
  body,
  adminId
) {
  return transaction(
    db,
    databaseId,
    async (t) => {

      const cert = await t.read(
        CERT,
        body.certId
      );

      check(
        cert &&
          cert.status === "pending" &&
          cert.$updatedAt === body.updated,

        "Application changed. Reload before deciding."
      );

      const id = cert.studentId;

      const attemptId = key("run", id);

      const attempt = unpack(
        await t.read(PRIVATE, attemptId)
      );

      // VERIFY PASSED EXAMINATION

      check(
        attempt?.done &&
          attempt.applied &&
          body.certId === key("onc", id) &&
          summary(attempt.rows).grade !== "F",

        "Missing passing exam or franchise approval."
      );

      const result = await t.read(
        RESULTS,
        key("onx", id)
      );

      const student = await t.read(
        ADM,
        id
      );

      // VERIFY ORIGINAL RESULT

      check(
        student &&

          attempt.fingerprint ===
            key(
              "c",
              student.courseType,
              student.courseName,
              subjects(student),
              student.createdById
            ) &&

          result?.marksArray ===
            JSON.stringify(attempt.rows) &&

          cert.createdById ===
            student.createdById,

        "Review changed admission or marks."
      );

      // ====================================
      // ADMIN REJECTION
      // ====================================

      if (body.reject) {

        await t.edit(
          CERT,
          body.certId,
          {
            status: "rejected",
          }
        );

        await t.edit(
          RESULTS,
          result.$id,
          {
            certificateApplied: false,
          }
        );

        await t.edit(
          PRIVATE,
          attemptId,

          encode({
            ...attempt,
            applied: false,
            rejectedBy: adminId,
          })
        );

        return {
          rejected: true,
        };
      }

      // ====================================
      // REVIEW MANUAL MARKS CORRECTION
      // ====================================

      if (
        attempt.adjustment &&
        body.confirmChange !==
          attempt.adjustment.id
      ) {

        return {
          review: attempt.adjustment,
        };
      }

      // ====================================
      // FINAL ADMIN APPROVAL
      // ====================================

      const totals = summary(attempt.rows);

      const fields = body.fields;

      check(
        fields?.status === "approved" &&

          fields.certificateNo &&

          fields.courseType ===
            student.courseType &&

          fields.studentName ===
            student.studentName &&

          fields.course ===
            student.courseName &&

          ["new", "old"].includes(
            fields.certificateDesign
          ),

        "Check approval fields."
      );

      const certificateNo =
        fields.certificateNo;

      await t.edit(
        CERT,
        body.certId,

        {
          ...fields,

          studentId: id,

          createdById:
            student.createdById,

          marksheetNo:
            certificateNo,

          ...totals,

          marks:
            totals.percentage,

          overallPercentage:
            totals.percentage,
        }
      );

      await t.edit(
        PRIVATE,
        attemptId,

        encode({
          ...attempt,

          approvedBy: adminId,

          certificateNo,
        })
      );

      return {
        approved: true,
      };
    }
  );
}

// ==========================================
// MAIN EXAMINATION SERVICE
// ==========================================

export function exam(
  db,
  databaseId,
  id,
  body,
  owner = null
) {
  return transaction(
    db,
    databaseId,
    async (t) => {

      // ====================================
      // VERIFY STUDENT ADMISSION
      // ====================================

      const student = await t.read(
        ADM,
        id
      );

      check(
        student &&

          (
            !owner ||

            (
              owner.$id ===
                student.createdById &&

              normalize(owner.email) ===
                normalize(student.franchiseEmail)
            )
          ),

        "Admission unavailable for this institute."
      );

      // ====================================
      // KEEP SEMESTER SYSTEM UNCHANGED
      // ====================================

      if (
        student.courseType === "semester" &&
        body.action === "status"
      ) {
        return {
          semester: true,
        };
      }

      check(
        types.includes(student.courseType),

        "Unsupported course."
      );

      // ====================================
      // LOAD EXAM ATTEMPT
      // ====================================

      const attemptId = key("run", id);

      const previous = await t.read(
        PRIVATE,
        attemptId
      );

      let attempt = unpack(previous);

      const names = subjects(student);

      const fingerprint = key(
        "c",
        student.courseType,
        student.courseName,
        names,
        student.createdById
      );

      const info = {
        course: student.courseName,
        name: student.studentName,
        subjects: names,
      };

      const historyId = key("log", id);

      // ====================================
      // LOAD EXAMINATION HISTORY
      // ====================================

      if (
        body.action === "status" ||
        body.action === "reset" ||
        body.action === "submit"
      ) {

        info.history =
          unpack(
            await t.read(
              PRIVATE,
              historyId
            )
          ) || [];
      }

      // ====================================
      // FRANCHISE EXAM MANAGEMENT
      // ====================================

      if (
        owner &&

        [
          "assign",
          "reset",
          "mode",
        ].includes(body.action)
      ) {

        const certificates = await t.find(
          CERT,
          "studentId",
          id
        );

        check(
          !certificates.length,

          "A certificate already exists. Contact BNMI."
        );

        const existing = await t.find(
          RESULTS,
          "studentId",
          id
        );

        // ==================================
        // RESET EXAMINATION
        // ==================================

        if (body.action === "reset") {

          check(
            attempt &&

              (
                !attempt.done ||

                summary(attempt.rows)
                  .grade === "F"
              ),

            "Only an unfinished or failed online exam can be reset."
          );

          if (attempt.done) {

            check(
              existing.length === 1 &&

                existing[0].$id ===
                  key("onx", id) &&

                !existing[0].certificateApplied,

              "Result needs review."
            );

            await t.del(
              RESULTS,
              existing[0].$id
            );

            for (
              let i = 0;
              i < attempt.rows.length;
              i++
            ) {
              await t.del(
                SUBJECT,
                key("ons", id, i)
              );
            }

          } else {

            check(
              !existing.length,

              "An existing result needs review."
            );
          }

          // ARCHIVE OLD EXAMINATION

          await t.add(
            PRIVATE,

            key(
              "hist",
              id,
              attempt.token
            ),

            encode({
              ...attempt,

              resetBy: owner.$id,

              resetAt: Date.now(),
            })
          );

          const entries = info.history;

          await t[
            entries.length ? "edit" : "add"
          ](
            PRIVATE,
            historyId,

            encode(
              [
                {
                  date:
                    attempt.finished ||
                    new Date().toISOString(),

                  score:
                    attempt.done
                      ? summary(attempt.rows)
                          .percentage
                      : null,
                },

                ...entries,

              ].slice(0, 100)
            )
          );

          await t.del(
            PRIVATE,
            attemptId
          );

          await t.edit(
            ADM,
            id,

            {
              examMode: "online",

              onlineExamStarted: false,

              examSubmitted: false,
            }
          );

          return {
            reset: true,
          };
        }

        // ==================================
        // PROTECT EXISTING RESULTS
        // ==================================

        check(
          !existing.length,

          "This student has saved marks. Open All Exam Results to review them."
        );

        check(
          !student.examSubmitted &&
            !attempt?.done,

          "Examination already submitted."
        );

        // ==================================
        // CHANGE ONLINE / OFFLINE MODE
        // ==================================

        if (body.action === "mode") {

          check(
            [
              "online",
              "offline",
              "",
            ].includes(body.mode),

            "Choose a valid examination mode."
          );

          if (
            normalize(student.examMode) ===
              body.mode &&

            (
              !attempt ||
              body.mode === "online"
            )
          ) {
            return {
              mode: body.mode,
              assigned: !!attempt,
            };
          }

          if (attempt) {

            check(
              body.mode !== "online",

              "An assignment already exists."
            );

            check(
              attempt.id === id &&

                attempt.due === 0 &&

                attempt.revision === 0 &&

                Array.isArray(attempt.rows) &&

                !attempt.rows.length &&

                attempt.answers &&

                Object.keys(
                  attempt.answers
                ).length === 0 &&

                !attempt.order &&

                !attempt.applied &&

                !attempt.approvedBy,

              "The student has begun the exam. Switching modes would interrupt it. Saved answers are unchanged."
            );

            const savedSubjectMarks =
              await t.find(
                SUBJECT,
                "studentId",
                id
              );

            check(
              !savedSubjectMarks.length,

              "Subject marks already exist."
            );

            // CANCEL UNUSED ASSIGNMENT

            await t.del(
              PRIVATE,
              attemptId
            );
          }

          await t.edit(
            ADM,
            id,

            {
              examMode: body.mode,

              onlineExamStarted: false,

              examSubmitted: false,
            }
          );

          return {
            mode: body.mode,
            assigned: false,
          };
        }

        // ==================================
        // PREVENT DUPLICATE ASSIGNMENT
        // ==================================

        if (attempt) {

          check(
            student.examMode === "online" &&

              student.onlineExamStarted &&

              attempt.fingerprint === fingerprint,

            "Existing assignment needs institute review."
          );

          check(
            !attempt.due,

            "The examination is already in progress."
          );

          return {
            assigned: true,
            alreadyAssigned: true,
          };
        }

        // ==================================
        // ASSIGN NEW EXAMINATION
        // ==================================

        check(
          names.length,

          "Admission has no subjects."
        );

        const existingSubjects = await t.find(
          SUBJECT,
          "studentId",
          id
        );

        check(
          !existingSubjects.length,

          "Existing subject marks need institute review."
        );

        const pointer = unpack(
          await t.read(
            PRIVATE,
            slot(student)
          )
        );

        check(
          pointer,

          "Upload a paper first for " +
            student.courseName
        );

        attempt = {
          id,
          token: randomUUID(),
          fingerprint,
          names,

          versions: [
            pointer.version,
          ],

          rows: [],
          answers: {},
          due: 0,
          revision: 0,
        };

        await t.add(
          PRIVATE,
          attemptId,
          encode(attempt)
        );

        await t.edit(
          ADM,
          id,

          {
            examMode: "online",

            onlineExamStarted: true,

            examSubmitted: false,
          }
        );

        return {
          assigned: true,
        };
      }

      // ====================================
      // EXAM NOT ASSIGNED
      // ====================================

      if (!attempt) {

        check(
          body.action === "status" ||
            body.action === "expire",

          "Exam has not been assigned."
        );

        return {
          ...info,

          waiting: true,

          mode: student.examMode,

          previous: !!student.examSubmitted,
        };
      }

      // ====================================
      // VERIFY ADMISSION DETAILS
      // ====================================

      check(
        attempt.done ||
          attempt.fingerprint === fingerprint,

        "Admission changed. Ask the institute to review the exam."
      );

    // ==========================================
// MANUAL ONLINE EXAM MARKS CORRECTION
// ==========================================

if (body.action === "adjust") {

  // ========================================
  // VERIFY FRANCHISE AND EXAMINATION
  // ========================================

  check(
    owner &&
      attempt.done &&
      student.examSubmitted &&
      attempt.fingerprint === fingerprint &&
      !attempt.approvedBy &&
      !attempt.certificateNo,

    "Only submitted online examinations without final certificate approval can be updated."
  );

  // ========================================
  // LOAD EXISTING RESULT
  // ========================================

  const resultId = key(
    "onx",
    id
  );

  const result = await t.read(
    RESULTS,
    resultId
  );

  const before =
    summary(attempt.rows).percentage;

  // ========================================
  // VERIFY RESULT OWNERSHIP AND VERSION
  // ========================================

  check(
    result &&
      result.studentId === id &&
      result.createdById === owner.$id &&
      result.status !== "approved" &&
      result.resultStatus !== "Approved" &&
      result.percentage === before &&
      result.marksArray ===
        JSON.stringify(attempt.rows) &&
      result.$updatedAt === body.updated,

    "Result changed or already approved. Please refresh and review."
  );

  // ========================================
  // CHECK EXISTING CERTIFICATE
  // ========================================

  const applications = await t.find(
    CERT,
    "studentId",
    id
  );

  const application = applications[0];

  check(
    !application ||

      (
        applications.length === 1 &&

        application.$id === key("onc", id) &&

        application.createdById ===
          owner.$id &&

        [
          "pending",
          "rejected",
        ].includes(application.status) &&

        !application.certificateNo &&

        !application.marksheetNo
      ),

    "Certificate already issued or another certificate exists. Contact BNMI administration."
  );

  // ========================================
  // VERIFY PENDING APPLICATION
  // ========================================

  const pending =
    application?.status === "pending";

  check(
    pending === !!attempt.applied &&

      pending === !!result.certificateApplied &&

      (
        !pending ||
        body.withdraw === true
      ),

    "Please refresh and confirm withdrawal of the pending certificate application."
  );

  // ========================================
  // VALIDATE REVISED MARKS
  // ========================================

  const total = body.total;

  const reason =
    typeof body.reason === "string"

      ? body.reason.trim()

      : "";

  check(
    Number.isInteger(total) &&
      total >= 0 &&
      total <= 100 &&
      total !== before,

    "Enter different whole-number marks between 0 and 100."
  );

  check(
    reason.length >= 5 &&
      reason.length <= 500,

    "Enter a correction reason between 5 and 500 characters."
  );

  // ========================================
  // CALCULATE INTEGER MARKS
  // ========================================

  const objective =
    Math.floor(total / 2);

  const practical =
    Math.ceil(total / 2);

  // ========================================
  // PREPARE ALL SUBJECT MARKS
  // ========================================

  const rows = attempt.rows.map(
    ({ subject }) => ({

      subject,

      objective,

      practical,

      total,

    })
  );

  // ========================================
  // PRESERVE CORRECTION HISTORY
  // ========================================

  const adjustment = {

    id: randomUUID(),

    by: owner.$id,

    at: new Date().toISOString(),

    original:
      attempt.adjustment?.original ??
      before,

    before,

    total,

    reason,
  };

  // ========================================
  // ARCHIVE PREVIOUS RESULT AND APPLICATION
  // ========================================

  await t.add(
    PRIVATE,

    key(
      "audit",
      id,
      adjustment.id
    ),

    encode({

      studentId: id,

      adjustment,

      previousRows:
        attempt.rows,

      previousApplication:
        application || null,

    })
  );

  // ========================================
  // WITHDRAW UNAPPROVED APPLICATION
  // ========================================

  if (application) {

    await t.del(
      CERT,
      application.$id
    );
  }

  // ========================================
  // UPDATE SUBJECT-WISE RESULTS
  // ========================================

  for (
    const [index, row]
    of rows.entries()
  ) {

    await t.edit(
      SUBJECT,

      key(
        "ons",
        id,
        index
      ),

      {
        subject: row.subject,

        objective: row.objective,

        practical: row.practical,

        total: row.total,
      }
    );
  }

  // ========================================
  // CALCULATE FINAL RESULT
  // ========================================

  const totals = summary(rows);

  // ========================================
  // UPDATE EXAM RESULTS COLLECTION
  // ========================================

  await t.edit(
    RESULTS,
    resultId,

    {
      marksArray:
        JSON.stringify(rows),

      totalMarks:
        totals.totalMarks,

      percentage:
        totals.percentage,

      grade:
        totals.grade,

      certificateApplied: false,

      ...(application
        ? {
            resultStatus: null,
          }
        : {}),
    }
  );

  // ========================================
  // UPDATE PRIVATE EXAMINATION RECORD
  // ========================================

  await t.edit(
    PRIVATE,
    attemptId,

    encode({

      ...attempt,

      rows,

      adjustment,

      applied: false,
    })
  );

  // ========================================
  // RETURN SUCCESS
  // ========================================

  return {
    adjusted: true,

    previousMarks: before,

    updatedMarks: total,

    objective,

    practical,

    grade: totals.grade,

    applicationWithdrawn: pending,
  };
}

      // ====================================
      // FRANCHISE CERTIFICATE APPLICATION
      // ====================================

      if (
        owner &&
        body.action === "apply"
      ) {

        check(
          attempt.done &&

            summary(attempt.rows).grade !== "F" &&

            attempt.fingerprint === fingerprint,

          "A matching passing result is required."
        );

        const resultId = key("onx", id);

        const certId = key("onc", id);

        const result = await t.read(
          RESULTS,
          resultId
        );

        // VERIFY RESULT

        check(
          result?.createdById === owner.$id &&

            result.marksArray ===
              JSON.stringify(attempt.rows) &&

            result.percentage ===
              summary(attempt.rows).percentage,

          "Result differs from the submitted exam. Contact BNMI."
        );

        const existing = await t.find(
          CERT,
          "studentId",
          id
        );

        check(
          !existing.length ||

            (
              existing.length === 1 &&

              existing[0].$id === certId &&

              existing[0].status === "rejected"
            ),

          "A certificate already exists for this student."
        );

        const totals = summary(attempt.rows);

        // CREATE CERTIFICATE REQUEST

        await t[
          existing.length ? "edit" : "add"
        ](
          CERT,
          certId,

          {
            studentId: id,

            studentName:
              student.studentName,

            course:
              student.courseName,

            courseCode:
              student.courseCode || "",

            courseType:
              student.courseType,

            semesterNumber: 1,

            createdById:
              owner.$id,

            instituteName:
              student.instituteName || "",

            franchiseId:
              student.franchiseId || "",

            photoId:
              student.photoId || "",

            ...totals,

            marks:
              totals.percentage,

            overallPercentage:
              totals.percentage,

            status: "pending",

            approvedSemesters: "",

            certificateNo: "",

            marksheetNo: "",

            issueDate: "",
          }
        );

        await t.edit(
          RESULTS,
          resultId,

          {
            certificateApplied: true,

            resultStatus: "Applied",
          }
        );

        await t.edit(
          PRIVATE,
          attemptId,

          encode({
            ...attempt,
            applied: true,
          })
        );

        return {
          applied: true,
        };
      }

      // ====================================
      // COMPLETED EXAMINATION
      // ====================================

      const complete = async () => {

        const application = await t.read(
          CERT,
          key("onc", id)
        );

        // VERIFY ADMIN APPROVAL

        const cert = [application].find(
          (item) =>

            attempt.applied &&

            attempt.approvedBy &&

            attempt.certificateNo ===
              item?.certificateNo &&

            item?.studentId === id &&

            item.createdById ===
              student.createdById &&

            item.courseType ===
              student.courseType &&

            item.status === "approved" &&

            item.certificateNo
        );

        const totals = summary(attempt.rows);

        // ==================================
        // STUDENT DOCUMENT DOWNLOAD
        // ==================================

        if (body.action === "document") {

          check(
            cert &&

              cert.$id === body.certId &&

              totals.grade !== "F",

            "Approved document unavailable."
          );

          const companies = await t.find(
            "franchise_approved",
            "email",
            student.franchiseEmail
          );

          const company = companies[0];

          const pick = (object, keys) =>
            Object.fromEntries(
              keys.split(" ").map(
                (field) => [
                  field,
                  object?.[field],
                ]
              )
            );

          const admission = pick(
            student,

            "$id studentName courseType courseName courseCode courseId rollNumber admissionDate subjects fatherName motherName surname relationType dob instituteName franchiseEmail photoId signatureId showFatherInCertificate showMotherInCertificate"
          );

          const organization = pick(
            company,

            "logo signature ownerName owner name city instituteName email address"
          );

          const result = {
            ...totals,

            $id: key("onx", id),

            studentId: id,

            course:
              student.courseName,

            courseType:
              student.courseType,

            semesterNumber: 1,

            marksArray:
              JSON.stringify(attempt.rows),

            createdAt:
              attempt.finished,
          };

          return {

            cert: pick(
              cert,

              "$id signatureId dob surname relationType subjects semesterNumber courseId selectedSubjectIds franchiseName studentId studentName course courseType courseCode coursePeriod duration certificateDesign certificateNo marksheetNo issueDate status percentage overallPercentage grade marks totalMarks photoId instituteName fatherName motherName verifyUrl franchiseEmail logo franchiseSignature ownerName city showFatherInCertificate showMotherInCertificate"
            ),

            data: {

              student_admissions: [
                admission,
              ],

              franchise_approved: [
                organization,
              ],

              exam_results: [
                result,
              ],

              student_subject_results:
                attempt.rows.map(
                  (row, index) => ({
                    ...row,

                    studentId: id,

                    $id: key(
                      "ons",
                      id,
                      index
                    ),

                    semesterNumber: 1,
                  })
                ),

              franchise_multiple_courses: [
                {
                  duration:
                    cert.duration,

                  courseName:
                    student.courseName,
                },
              ],
            },
          };
        }

        // ==================================
        // RETURN STUDENT RESULT
        // ==================================

        return {

          ...info,

          done: true,

          originalScore:
            attempt.adjustment?.original,

          rows: attempt.rows,

          ...totals,

          finished:
            attempt.finished,

          approval:
            application?.status,

          document:

            cert && totals.grade !== "F"

              ? {
                  id: cert.$id,

                  number:
                    cert.certificateNo,

                  marksheet:
                    cert.marksheetNo ||
                    cert.certificateNo,

                  date:
                    cert.issueDate,

                  institute:
                    cert.instituteName,

                  period:
                    cert.coursePeriod,

                  grade:
                    cert.grade,

                  student:
                    cert.studentName,

                  course:
                    cert.course,
                }

              : null,
        };
      };

      // ====================================
      // RETURN SAVED RESULT
      // ====================================

      if (attempt.done) {
        return complete();
      }

      check(
        body.action !== "document",

        "Approval required."
      );

      // ====================================
      // VERIFY ACTIVE ONLINE EXAM
      // ====================================

      check(
        student.onlineExamStarted === true &&

          student.examMode === "online" &&

          !student.examSubmitted,

        "This examination is inactive."
      );

      const index = 0;

      let changed = false;

      // ====================================
      // STUDENT BEGINS EXAMINATION
      // ====================================

      if (
        body.action === "begin" &&
        !attempt.due
      ) {

        check(
          body.token === attempt.token &&
            body.index === index,

          "Refresh the exam."
        );

        // 60 MINUTES

        attempt.due =
          Date.now() + 3600000;

        // SHUFFLE 100 QUESTIONS

        attempt.order = shuffle(
          Array.from(
            { length: 100 },
            (_, i) => i
          )
        );

        changed = true;
      }

      // ====================================
      // CURRENT EXAM STATE
      // ====================================

      const state = () => ({
        ...info,

        token: attempt.token,

        index: attempt.rows.length,

        rows: attempt.rows,

        revision: attempt.revision,

        due: attempt.due,

        now: Date.now(),
      });

      if (!attempt.due) {

        check(
          [
            "status",
            "expire",
            "submit",
          ].includes(body.action),

          "Start your paper first."
        );

        return state();
      }

      // ====================================
      // CHECK EXAMINATION TIMER
      // ====================================

      const expired =
        Date.now() >= attempt.due;

      if (
        !expired &&
        body.action === "expire"
      ) {
        return state();
      }

      // ====================================
      // LOAD ASSIGNED QUESTION PAPER
      // ====================================

      const paper =
        body.action === "save" &&
        !expired

          ? null

          : unpack(
              await t.read(
                PRIVATE,
                attempt.versions[index]
              )
            );

      if (
        body.action !== "save" ||
        expired
      ) {

        check(
          paper?.questions?.length === 100,

          "Assigned paper unavailable."
        );
      }

      const questions = paper

        ? attempt.order.map(
            (i) => paper.questions[i]
          )

        : null;

      // ====================================
      // SAVE STUDENT ANSWERS
      // ====================================

      if (
        !expired &&

        [
          "save",
          "submit",
        ].includes(body.action)
      ) {

        check(
          body.token === attempt.token &&

            body.index === index &&

            body.revision === attempt.revision,

          "Exam changed in another tab. Reload to resume."
        );

        // VALIDATE ANSWERS

        check(
          body.answers &&

            typeof body.answers === "object" &&

            !Array.isArray(body.answers) &&

            Object.entries(body.answers).every(
              ([question, answer]) =>

                /^(0|[1-9]\d?)$/.test(question) &&

                Number.isInteger(answer) &&

                answer >= 0 &&

                answer < 4
            ),

          "Invalid answers."
        );

        attempt.answers = body.answers;

        attempt.revision++;

        changed = true;
      }

      // ====================================
      // SUBMIT EXAMINATION
      // ====================================

      if (
        expired ||
        body.action === "submit"
      ) {

        attempt.rows = score(
          names,
          questions,
          attempt.answers
        );

        attempt.answers = {};

        attempt.due = 0;

        attempt.revision++;

        delete attempt.order;

        await record(
          t,
          student,
          attempt
        );

        changed = true;
      }

      // ====================================
      // SAVE PRIVATE EXAMINATION DATA
      // ====================================

      if (changed) {

        await t.edit(
          PRIVATE,
          attemptId,

          encode(
            attempt,

            Math.ceil(
              attempt.due / 1000
            )
          )
        );
      }

      if (attempt.done) {
        return complete();
      }

      if (
        !attempt.due ||
        body.action === "expire"
      ) {
        return state();
      }

      // ====================================
      // ANSWERS SAVED
      // ====================================

      if (body.action === "save") {

        return {
          saved: true,

          revision:
            attempt.revision,

          now:
            Date.now(),
        };
      }

      // ====================================
      // RETURN QUESTIONS WITHOUT ANSWER KEY
      // ====================================

      return {
        ...state(),

        answers:
          attempt.answers,

        questions:
          questions.map(
            ({ text, options }) => ({
              text,
              options,
            })
          ),
      };
    }
  );
}
// ==========================================
// APPROVED CERTIFICATE MARKS CORRECTION
// ==========================================

export async function correction(
  db,
  databaseId,
  body,
  actor,
  isAdmin
) {

  const { action, id } = body;

  // ========================================
  // ADMIN LOAD CORRECTION REQUESTS
  // ========================================

  if (action === "correctionList") {

    check(
      isAdmin,
      "Admin access required."
    );

    const page = await db.listDocuments({

      databaseId,

      collectionId: PRIVATE,

      queries: [

        Query.equal("due", -1),

        Query.limit(50),

        ...(
          body.cursor

            ? [
                Query.cursorAfter(
                  body.cursor
                ),
              ]

            : []
        ),
      ],
    });

    const documents = page.documents;

    return {

      items: documents
        .map(unpack)
        .filter(
          (item) =>
            item.kind === "correction"
        ),

      next:
        documents.length === 50

          ? documents.at(-1).$id

          : null,
    };
  }

  // ========================================
  // VALIDATE STUDENT ID
  // ========================================

  check(
    typeof id === "string" &&
      id.length > 0,

    "Missing student admission ID."
  );

  return transaction(
    db,
    databaseId,

    async (t) => {

      // ====================================
      // CORRECTION REQUEST IDENTIFIER
      // ====================================

      const queueId = key(
        "fix",
        id
      );

      const pending = unpack(
        await t.read(
          PRIVATE,
          queueId
        )
      );

      const deciding =
        action === "correctionDecision";

      // ====================================
      // VERIFY ADMIN DECISION
      // ====================================

      if (deciding) {

        check(
          isAdmin &&

            pending?.kind === "correction" &&

            pending.id === id &&

            pending.requestId ===
              body.requestId &&

            typeof body.approve === "boolean",

          "Correction request changed. Refresh the correction list."
        );

        check(
          actor.$id !== pending.by,

          "Another administrator must review this request."
        );

      } else {

        check(
          !isAdmin &&
            action === "requestCorrection",

          "Invalid correction operation."
        );
      }

      // ====================================
      // ARCHIVE ADMIN DECISION
      // ====================================

      async function close(status) {

        await t.add(
          PRIVATE,

          key(
            "audit",
            id,
            pending.requestId
          ),

          encode({

            ...pending,

            status,

            decidedBy: actor.$id,

            decidedAt:
              new Date().toISOString(),
          })
        );

        await t.del(
          PRIVATE,
          queueId
        );

        return {
          status,
        };
      }

      // ====================================
      // REJECT CORRECTION REQUEST
      // ====================================

      if (
        deciding &&
        !body.approve
      ) {

        return close("rejected");
      }

      // ====================================
      // LOAD STUDENT ADMISSION
      // ====================================

      const student = await t.read(
        ADM,
        id
      );

      check(
        student &&

          types.includes(
            student.courseType
          ) &&

          student.examSubmitted &&

          (
            deciding

              ? student.createdById ===
                pending.by

              : student.createdById ===
                  actor.$id &&

                normalize(
                  student.franchiseEmail
                ) ===
                  normalize(actor.email)
          ),

        "This admission is unavailable."
      );

      // ====================================
      // LOAD EXISTING EXAMINATION RECORDS
      // ====================================

      const runId = key("run", id);

      const resultId = key("onx", id);

      const certId = key("onc", id);

      const attempt = unpack(
        await t.read(
          PRIVATE,
          runId
        )
      );

      const result = await t.read(
        RESULTS,
        resultId
      );

      const cert = await t.read(
        CERT,
        certId
      );

      // ====================================
      // VERIFY APPROVED CERTIFICATE
      // ====================================

      check(
        attempt?.id === id &&

          attempt.done &&

          attempt.applied &&

          attempt.approvedBy &&

          attempt.fingerprint ===
            key(
              "c",
              student.courseType,
              student.courseName,
              subjects(student),
              student.createdById
            ) &&

          cert?.status === "approved" &&

          cert.studentId === id &&

          cert.createdById ===
            student.createdById &&

          cert.certificateNo &&

          cert.certificateNo ===
            attempt.certificateNo &&

          result?.studentId === id &&

          result.createdById ===
            student.createdById &&

          result.marksArray ===
            JSON.stringify(attempt.rows) &&

          result.percentage ===
            summary(attempt.rows).percentage &&

          cert.percentage ===
            result.percentage,

        "Approved certificate and online result must match."
      );

      // ====================================
      // FRANCHISE SUBMITS CORRECTION REQUEST
      // ====================================

      if (!deciding) {

        check(
          !pending,

          "A correction is already awaiting BNMI approval."
        );

        check(
          body.updated === result.$updatedAt,

          "Result information changed. Refresh the student list."
        );

        const reason =
          typeof body.reason === "string"

            ? body.reason.trim()

            : "";

        check(
          reason.length >= 5 &&
            reason.length <= 500,

          "Enter a reason between 5 and 500 characters."
        );

        check(
          Number.isInteger(body.total) &&

            body.total >= 40 &&

            body.total <= 100 &&

            body.total !== result.percentage,

          "Enter different passing marks between 40 and 100."
        );

        // ==================================
        // SAVE PRIVATE CORRECTION REQUEST
        // ==================================

        await t.add(
          PRIVATE,

          queueId,

          encode(

            {
              kind: "correction",

              id,

              requestId: randomUUID(),

              by: actor.$id,

              at: new Date().toISOString(),

              name: student.studentName,

              institute:
                student.instituteName,

              course:
                student.courseName,

              number:
                cert.certificateNo,

              before:
                result.percentage,

              original:
                attempt.adjustment?.original ??
                result.percentage,

              total:
                body.total,

              reason,

              resultVersion:
                result.$updatedAt,

              certVersion:
                cert.$updatedAt,
            },

            -1
          )
        );

        return {
          status: "pending",
        };
      }

      // ====================================
      // ADMIN APPROVAL VALIDATION
      // ====================================

      check(
        pending.resultVersion ===
          result.$updatedAt &&

          pending.certVersion ===
            cert.$updatedAt &&

          pending.number ===
            cert.certificateNo &&

          pending.before ===
            result.percentage,

        "Records changed. Reject and request a fresh review."
      );

      const total = pending.total;

      check(
        Number.isInteger(total) &&
          total >= 40 &&
          total <= 100,

        "Invalid revised marks."
      );

      // ====================================
      // CALCULATE NEW INTEGER MARKS
      // ====================================

      const rows = attempt.rows.map(
        ({ subject }) => ({

          subject,

          objective:
            Math.floor(total / 2),

          practical:
            Math.ceil(total / 2),

          total,
        })
      );

      const totals = summary(rows);

      // ====================================
      // UPDATE ALL SUBJECT MARKS
      // ====================================

      for (
        const [index, row]
        of rows.entries()
      ) {

        await t.edit(
          SUBJECT,

          key(
            "ons",
            id,
            index
          ),

          row
        );
      }

      // ====================================
      // UPDATE EXAM RESULT
      // ====================================

      await t.edit(
        RESULTS,

        resultId,

        {
          ...totals,

          marksArray:
            JSON.stringify(rows),
        }
      );

      // ====================================
      // UPDATE APPROVED CERTIFICATE
      // ====================================

      await t.edit(
        CERT,

        certId,

        {
          ...totals,

          marks: total,

          overallPercentage: total,
        }
      );

      // ====================================
      // UPDATE PRIVATE EXAMINATION RECORD
      // ====================================

      await t.edit(
        PRIVATE,

        runId,

        encode({

          ...attempt,

          rows,

          adjustment: {

            ...pending,

            id: pending.requestId,

            approvedBy: actor.$id,
          },
        })
      );

      // ====================================
      // COMPLETE CORRECTION
      // ====================================

      return close("approved");
    }
  );
}