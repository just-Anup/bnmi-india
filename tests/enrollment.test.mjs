import test from "node:test";

import assert from "node:assert/strict";

import {
  createAdmissionId,
  admissionId,
  enrollmentNumber
} from "../src/lib/enrollment.mjs";

import {
  verifyEnrollment
} from "../src/lib/verify-enrollment.mjs";

test("Generate 10000 unique enrollment numbers", () => {

  const ids = new Set();

  for (let n = 0; n < 10000; n++) {

    const id = createAdmissionId(
      "2026-12-19",
      {
        atcCode: "ATC-0012"
      }
    );

    assert.ok(id.length <= 36);

    const number = enrollmentNumber(id);

    assert.match(
      number,
      /^BNMI\/2026\/ATC0012\/[A-Z2-9]{10}$/
    );

    assert.equal(
      admissionId(
        " " + number.toLowerCase() + " "
      ),
      id
    );

    assert.equal(
      admissionId(id),
      id
    );

    assert.equal(
      admissionId("BNMI/OLD/" + id),
      null
    );

    ids.add(id);
  }

  assert.equal(ids.size, 10000);
});

test("Existing students", () => {

  for (const id of [
    "6941a1234567890ab123",
    "Ab_C.d-9"
  ]) {

    assert.equal(
      admissionId(enrollmentNumber(id)),
      id
    );
  }

  assert.match(

    createAdmissionId(
      "2026-01-01",
      { $id: "abc123456" }
    ),

    /^BNMI-2026-123456-/
  );
});

test("Reject invalid enrollment numbers", () => {

  for (const input of [
    "BNMI-1234567890",
    "BNMI/OLD/../ab",
    "BNMI/OLD/",
    "",
    {},
    null
  ]) {

    assert.equal(
      admissionId(input),
      null
    );
  }
});

const id = "student1";

const Query = {

  equal: (field, value) => [
    field,
    value
  ],

  orderDesc: (field) => field,

  limit: (n) => n

};

function mock(status) {

  return {

    async getDocument(_, collection, key) {

      if (key === "missing") {

        throw {
          type: "document_not_found"
        };
      }

      if (collection === "franchise_approved") {

        return {
          instituteName: "Test",
          wallet: "private"
        };
      }

      return {
        $id: key,
        studentName: "Same Name",
        franchiseId: "center",
        password: "private",
        mobile: "private"
      };
    },

    async listDocuments(_, collection, filters) {

      assert.deepEqual(
        filters[0],
        ["studentId", id]
      );

      if (collection === "certificates") {

        assert.deepEqual(
          filters[1],
          ["status", "approved"]
        );

        return {

          documents: [
            {
              studentId: id,
              status,
              certificateNo: "C-01"
            }
          ]

        };
      }

      assert.equal(
        status,
        "approved"
      );

      return {
        documents: [
          {
            studentId: id,
            grade: "B",
            percentage: 0
          }
        ]
      };
    }

  };
}

test("Missing and unapproved certificates", async () => {

  assert.equal(

    await verifyEnrollment(
      mock(),
      "db",
      Query,
      "missing"
    ),

    null
  );

  for (const status of [
    "pending",
    "rejected"
  ]) {

    const data = await verifyEnrollment(
      mock(status),
      "db",
      Query,
      id
    );

    assert.equal(
      data.certificate,
      null
    );

    assert.equal(
      data.enrollmentNumber,
      "BNMI/OLD/student1"
    );

    assert.ok(
      !JSON.stringify(data).includes("private")
    );
  }
});

test("Approved certificate verification", async () => {

  const data = await verifyEnrollment(
    mock("approved"),
    "db",
    Query,
    id
  );

  assert.equal(
    data.certificate.certificateNo,
    "C-01"
  );

  assert.equal(
    data.certificate.percentage,
    0
  );

  assert.ok(
    !JSON.stringify(data).includes("private")
  );
});