import {
  services,
  C,
  get,
  json,
  errorResponse,
  fail,
  validSignature,
  settle,
} from "@/lib/learning-server";

export const runtime = "nodejs";

export async function POST(request) {
  try {
    const raw = await request.text();

    const signature = request.headers.get(
      "x-razorpay-signature"
    );

    if (
      !validSignature(
        raw,
        signature,
        process.env
          .RAZORPAY_LEARNING_WEBHOOK_SECRET
      )
    ) {
      fail("Invalid signature.", 401);
    }

    const event = JSON.parse(raw);

    if (event.event !== "order.paid") {
      return json({
        ignored: true,
      });
    }

    const o =
      event.payload?.order?.entity;

    const p =
      event.payload?.payment?.entity;

    if (
      o?.notes?.purpose !== "bnmi_learning"
    ) {
      return json({
        ignored: true,
      });
    }

    const { db } = services();

    const record = await get(
      db,
      C.purchases,
      o.notes.purchaseId
    );

    if (
      !record ||
      record.orderId !== o.id ||
      !p?.id
    ) {
      fail(
        "Order does not match.",
        409
      );
    }

    await settle(
      db,
      record,
      p.id
    );

    return json({
      ok: true,
    });
  } catch (e) {
    return errorResponse(e);
  }
}