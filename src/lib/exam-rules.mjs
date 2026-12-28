// ==========================================
// SUPPORTED COURSE TYPES
// ==========================================

export const types = [
  "single",
  "beauty",
  "multiple",
];

// ==========================================
// NORMALIZE TEXT
// ==========================================

export const normalize = (value) =>
  String(value ?? "")
    .normalize("NFC")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();

// ==========================================
// GET STUDENT SUBJECTS
// ==========================================

export function subjects(student) {

  const raw = String(
    student.subjects || ""
  ).trim();

  const rows =
    student.courseType === "multiple"

      ? raw.split(
          raw.includes("||")
            ? "||"
            : /,\s*(?![^()]*\))/
        )

      : [
          raw || student.courseName,
        ];

  return [
    ...new Map(

      rows
        .filter(normalize)

        .map((subject) => [
          normalize(subject),
          subject.trim(),
        ])

    ).values(),
  ];
}

// ==========================================
// VALIDATE EXCEL QUESTION PAPER
// ==========================================

export function validate(rows) {

  if (
    !Array.isArray(rows) ||
    rows.length !== 100
  ) {
    throw new Error(
      "Provide exactly 100 question rows."
    );
  }

  const seen = new Set();

  return rows.map((row, index) => {

    const check = (
      condition,
      message
    ) => {
      if (!condition) {
        throw new Error(
          `Excel row ${index + 2}. ${message}`
        );
      }
    };

    const cell = (key) =>
      String(row?.[key] ?? "").trim();

    // ======================================
    // QUESTION
    // ======================================

    const text = cell("Question");

    check(
      text.length > 0,
      "Question is missing."
    );

    check(
      text.length <= 1000,
      "Question exceeds 1000 characters."
    );

    check(
      !seen.has(normalize(text)),
      "Duplicate question found."
    );

    seen.add(normalize(text));

    // ======================================
    // OPTIONS
    // ======================================

    const options = [
      cell("Option1"),
      cell("Option2"),
      cell("Option3"),
      cell("Option4"),
    ];

    check(
      options.every(
        (option) =>
          option &&
          option.length <= 400
      ),

      "Provide four valid options."
    );

    check(
      new Set(
        options.map(normalize)
      ).size === 4,

      "All four options must be different."
    );

    // ======================================
    // CORRECT ANSWER
    // ======================================

    const correctAnswer =
      cell("Correct");

    const answer =
      options
        .map(normalize)
        .indexOf(
          normalize(correctAnswer)
        );

    check(
      answer >= 0,

      "Correct must contain the complete correct option text."
    );

    return {
      text,
      options,
      answer,
    };
  });
}

// ==========================================
// CALCULATE ONLINE EXAMINATION MARKS
// ==========================================

export function score(
  names,
  questions,
  answers
) {

  if (
    !Array.isArray(questions) ||
    questions.length !== 100
  ) {
    throw new Error(
      "Incomplete question paper."
    );
  }

  if (
    !Array.isArray(names) ||
    names.length === 0
  ) {
    throw new Error(
      "No subjects found."
    );
  }

  // ========================================
  // COUNT CORRECT ANSWERS
  // ========================================

  const total = questions.filter(
    (question, index) =>
      answers[index] === question.answer
  ).length;

  // ========================================
  // INTEGER MARKS CALCULATION
  // ========================================

  const objective = Math.floor(
    total / 2
  );

  const practical = Math.ceil(
    total / 2
  );

  // ========================================
  // VALIDATE MARKS
  // ========================================

  if (
    !Number.isInteger(objective) ||
    !Number.isInteger(practical) ||
    !Number.isInteger(total) ||
    objective + practical !== total
  ) {
    throw new Error(
      "Invalid examination marks."
    );
  }

  // ========================================
  // SAME MARKS FOR EVERY SUBJECT
  // ========================================

  return names.map((subject) => ({

    subject,

    objective,

    practical,

    total,

  }));
}

// ==========================================
// CALCULATE FINAL RESULT
// ==========================================

export function summary(rows) {

  if (
    !Array.isArray(rows) ||
    rows.length === 0
  ) {
    throw new Error(
      "No examination marks available."
    );
  }

  const totalMarks = rows.reduce(
    (sum, row) =>
      sum + Number(row.total),
    0
  );

  const percentage = Math.round(
    totalMarks / rows.length
  );

  const grade =
    percentage >= 85
      ? "A+"
      : percentage >= 70
        ? "A"
        : percentage >= 55
          ? "B"
          : percentage >= 40
            ? "C"
            : "F";

  return {
    totalMarks,
    percentage,
    grade,
  };
}