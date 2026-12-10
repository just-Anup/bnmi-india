"use client";

import { account } from "@/lib/appwrite";

// ==========================================
// ADMIN API REQUEST
// ==========================================

export async function learningApi(
  path,
  body,
  requireAuth = false
) {
  let jwt;

  try {
    jwt = (await account.createJWT()).jwt;

  } catch {
    if (requireAuth) {
      throw new Error(
        "Please sign in to your admin account."
      );
    }
  }

  const res = await fetch(path, {
    method: body ? "POST" : "GET",

    headers: {
      ...(body
        ? { "Content-Type": "application/json" }
        : {}),

      ...(jwt
        ? { "x-appwrite-jwt": jwt }
        : {}),
    },

    ...(body
      ? { body: JSON.stringify(body) }
      : {}),

    cache: "no-store",
  });

  const data = await res.json()
    .catch(() => ({}));

  if (!res.ok) {
    throw new Error(
      data.error || `Request failed (${res.status})`
    );
  }

  return data;
}

// ==========================================
// STUDENT LEARNING API
// ==========================================

export async function api(
  params = "",
  body
) {
  const res = await fetch(
    `/api/learning/v2${params}`,
    {
      method: body ? "POST" : "GET",

      credentials: "same-origin",

      headers: {
        ...(body
          ? { "Content-Type": "application/json" }
          : {}),
      },

      ...(body
        ? { body: JSON.stringify(body) }
        : {}),

      cache: "no-store",
    }
  );

  const data = await res.json()
    .catch(() => ({}));

  if (!res.ok) {
    throw new Error(
      data.error || `Request failed (${res.status})`
    );
  }

  return data;
}

// ==========================================
// ADMIN LEARNING API
// ==========================================

export const adminApi = (
  params = "",
  body
) => {
  return learningApi(
    `/api/admin/learning/v2${params}`,
    body,
    true
  );
};

// ==========================================
// FORMAT PRICE
// ==========================================

export const money = (paise) => {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
  }).format((paise || 0) / 100);
};

// ==========================================
// RAZORPAY CHECKOUT
// ==========================================

let checkoutPromise;

export function checkout() {
  if (window.Razorpay) {
    return Promise.resolve(window.Razorpay);
  }

  if (!checkoutPromise) {
    checkoutPromise = new Promise(
      (resolve, reject) => {
        const script =
          document.createElement("script");

        script.src =
          "https://checkout.razorpay.com/v1/checkout.js";

        script.onload = () => {
          resolve(window.Razorpay);
        };

        script.onerror = () => {
          checkoutPromise = null;

          script.remove();

          reject(
            new Error(
              "Unable to load Razorpay Checkout."
            )
          );
        };

        document.head.appendChild(script);
      }
    );
  }

  return checkoutPromise;
}