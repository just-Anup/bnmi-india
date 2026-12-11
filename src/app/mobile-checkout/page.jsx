"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  ShieldCheck,
  CheckCircle2,
  CreditCard,
  LockKeyhole,
  LoaderCircle,
  RefreshCw,
  GraduationCap,
  Smartphone,
} from "lucide-react";

import {
  checkout,
  money,
} from "@/lib/learning-client";

async function checkoutApi(ticket, action, details = {}) {
  const response = await fetch(
    "/api/student/mobile-checkout",
    {
      method: "POST",

      headers: {
        "Content-Type": "application/json",
      },

      credentials: "omit",
      cache: "no-store",

      body: JSON.stringify({
        ...details,
        ticket,
        action,
      }),
    }
  );

  const data = await response.json().catch(
    () => null
  );

  if (!response.ok || !data) {
    throw new Error(
      data?.error ||
        "Unable to connect to the payment service."
    );
  }

  return data;
}

export default function MobileCheckoutPage() {
  const [ticket, setTicket] = useState("");
  const [order, setOrder] = useState(null);

  const [busy, setBusy] = useState(true);
  const [ready, setReady] = useState(false);
  const [paid, setPaid] = useState(false);
  const [error, setError] = useState("");

  const started = useRef(false);
  const razorpay = useRef(null);
  const processing = useRef(false);

  // ========================================
  // PREPARE PAYMENT ORDER
  // ========================================

  const prepareCheckout = useCallback(
    async (checkoutTicket) => {
      if (processing.current) return;

      processing.current = true;

      setBusy(true);
      setReady(false);
      setError("");

      try {
        const result = await checkoutApi(
          checkoutTicket,
          "order"
        );

        setOrder(result);

        // Payment might already have been
        // completed on the website.

        if (result.owned) {
          setPaid(true);
          return;
        }

        if (
          !result.orderId ||
          !result.key ||
          !Number.isFinite(result.amount)
        ) {
          throw new Error(
            "Invalid checkout order."
          );
        }

        // Load the existing Razorpay script.

        razorpay.current = await checkout();

        if (!razorpay.current) {
          throw new Error(
            "Unable to load Razorpay."
          );
        }

        setReady(true);

      } catch (err) {
        setError(err.message);

      } finally {
        processing.current = false;
        setBusy(false);
      }
    },
    []
  );

  // ========================================
  // READ MOBILE CHECKOUT TICKET
  // ========================================

  useEffect(() => {
    if (started.current) return;

    started.current = true;

    const checkoutTicket =
      window.location.hash.slice(1);

    if (!checkoutTicket) {
      setError(
        "Open this checkout from the BNMI mobile app."
      );

      setBusy(false);

      return;
    }

    // Remove the temporary ticket from
    // the visible browser URL.

    window.history.replaceState(
      null,
      "",
      window.location.pathname
    );

    setTicket(checkoutTicket);

    prepareCheckout(checkoutTicket);

  }, [prepareCheckout]);

  // ========================================
  // OPEN RAZORPAY
  // ========================================

  function payNow() {
    if (
      !ticket ||
      !order ||
      !ready ||
      !razorpay.current ||
      processing.current
    ) {
      return;
    }

    processing.current = true;

    setBusy(true);
    setError("");

    let verifying = false;

    try {
      const Razorpay = razorpay.current;

      const widget = new Razorpay({
        key: order.key,

        amount: order.amount,

        currency: "INR",

        name: "BNMI Learning",

        description:
          order.title || "Course purchase",

        order_id: order.orderId,

        theme: {
          color: "#0891b2",
        },

        // ==================================
        // VERIFY SUCCESSFUL PAYMENT
        // ==================================

        handler: async function (response) {
          verifying = true;

          try {
            const result = await checkoutApi(
              ticket,
              "verify",
              {
                orderId:
                  response.razorpay_order_id,

                paymentId:
                  response.razorpay_payment_id,

                signature:
                  response.razorpay_signature,
              }
            );

            if (!result.owned) {
              throw new Error(
                "Payment verification is pending."
              );
            }

            setPaid(true);

            setError("");

          } catch (err) {
            setError(
              `${err.message} If money was debited, use Restore payment before paying again.`
            );

          } finally {
            processing.current = false;
            setBusy(false);
          }
        },

        modal: {
          ondismiss: function () {
            if (!verifying) {
              processing.current = false;
              setBusy(false);
            }
          },
        },
      });

      widget.on(
        "payment.failed",
        function () {
          setError(
            "Payment did not complete. If money was debited, use Restore payment before retrying."
          );
        }
      );

      widget.open();

    } catch (err) {
      setError(err.message);

      processing.current = false;
      setBusy(false);
    }
  }

  // ========================================
  // RESTORE PREVIOUS PAYMENT
  // ========================================

  async function restorePayment() {
    if (!ticket || processing.current) {
      return;
    }

    processing.current = true;

    setBusy(true);
    setError("");

    try {
      const result = await checkoutApi(
        ticket,
        "recover"
      );

      if (!result.owned) {
        throw new Error(
          "Payment confirmation is pending."
        );
      }

      setPaid(true);

    } catch (err) {
      setError(err.message);

    } finally {
      processing.current = false;
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#f1f5f9] px-5 py-10">

      <div className="mx-auto max-w-md">

        {/* BNMI HEADER */}

        <div className="mb-7 text-center">

          <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-3xl bg-[#142340] text-white shadow-xl">

            <GraduationCap size={40} />

          </div>

          <h1 className="text-3xl font-black text-[#142340]">
            BNMI Learning
          </h1>

          <p className="mt-2 text-sm text-slate-500">
            Secure course checkout
          </p>

        </div>

        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xl">

          {paid ? (

            /* PAYMENT SUCCESS */

            <div className="py-6 text-center">

              <div className="mx-auto mb-6 flex h-24 w-24 animate-pulse items-center justify-center rounded-full bg-green-100">

                <CheckCircle2
                  size={52}
                  className="text-green-600"
                />

              </div>

              <h2 className="text-2xl font-black text-slate-900">
                Course Unlocked!
              </h2>

              <p className="mt-3 text-slate-500">
                Your course access has been confirmed.
                All premium lessons are now available.
              </p>

              <div className="mt-7 rounded-2xl border border-green-200 bg-green-50 p-5">

                <Smartphone
                  size={30}
                  className="mx-auto mb-3 text-green-700"
                />

                <p className="font-bold text-green-800">
                  Return to BNMI App
                </p>

                <p className="mt-2 text-sm text-green-700">
                  Close this checkout window using
                  the browser close or back button.
                  Your course access will refresh
                  in the app.
                </p>

              </div>

            </div>

          ) : (

            <>

              {/* COURSE DETAILS */}

              <div className="flex items-center gap-4">

                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-cyan-50 text-cyan-700">

                  <GraduationCap size={28} />

                </div>

                <div>

                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Selected course
                  </p>

                  <h2 className="mt-1 text-lg font-bold text-slate-900">
                    {order?.title || "Course checkout"}
                  </h2>

                </div>

              </div>

              <div className="my-6 border-t border-slate-100" />

              {/* PRICE */}

              <p className="text-sm text-slate-500">
                Total amount
              </p>

              <h3 className="mt-2 text-4xl font-black text-[#142340]">

                {order?.amount != null
                  ? money(order.amount)
                  : "—"}

              </h3>

              {/* COURSE BENEFITS */}

              <div className="my-6 space-y-4">

                {[
                  "Unlock all premium lessons",
                  "Watch on mobile and website",
                  "Learn at your own pace",
                ].map((benefit) => (

                  <div
                    key={benefit}
                    className="flex items-center gap-3 text-sm text-slate-600"
                  >

                    <CheckCircle2
                      size={19}
                      className="shrink-0 text-cyan-600"
                    />

                    {benefit}

                  </div>

                ))}

              </div>

              {/* PAYMENT ERRORS */}

              {error && (

                <div
                  role="alert"
                  className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
                >
                  {error}
                </div>

              )}

              {/* PAY NOW BUTTON */}

              {ticket && (

                <button

                  type="button"

                  disabled={busy}

                  onClick={
                    ready
                      ? payNow
                      : () => prepareCheckout(ticket)
                  }

                  className="flex w-full items-center justify-center gap-3 rounded-2xl bg-[#0891b2] px-5 py-4 font-bold text-white shadow-lg transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-60"
                >

                  {busy ? (

                    <>

                      <LoaderCircle
                        size={21}
                        className="animate-spin"
                      />

                      Processing...

                    </>

                  ) : (

                    <>

                      <CreditCard size={22} />

                      {ready
                        ? `Pay ${money(order.amount)}`
                        : "Retry checkout"}

                    </>

                  )}

                </button>

              )}

              {/* RESTORE PAYMENT */}

              {ticket && (

                <button
                  type="button"
                  disabled={busy}
                  onClick={restorePayment}
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 px-5 py-3 text-sm font-semibold text-[#142340] transition hover:bg-slate-50 disabled:opacity-50"
                >

                  <RefreshCw size={17} />

                  Restore previous payment

                </button>

              )}

              <div className="mt-6 flex items-center justify-center gap-2 text-xs text-slate-400">

                <LockKeyhole size={14} />

                Secured by Razorpay

              </div>

            </>

          )}

        </div>

        <div className="mt-6 flex items-center justify-center gap-2 text-xs text-slate-500">

          <ShieldCheck size={18} />

          Secure and encrypted payments

        </div>

      </div>

    </main>
  );
}