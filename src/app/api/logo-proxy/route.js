import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const APPWRITE_ENDPOINT =
  process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT;

const APPWRITE_PROJECT_ID =
  process.env.NEXT_PUBLIC_APPWRITE_PROJECT_ID;

// Approved Appwrite origins
const ALLOWED_ORIGINS = new Set([
  "https://cloud.appwrite.io",
  "https://fra.cloud.appwrite.io",
  "https://api.bnmiindia.org",
]);

// Automatically allow your configured Appwrite endpoint
if (APPWRITE_ENDPOINT) {
  try {
    const endpoint = new URL(APPWRITE_ENDPOINT);

    if (endpoint.protocol === "https:") {
      ALLOWED_ORIGINS.add(endpoint.origin);
    }
  } catch {
    console.error("Invalid Appwrite endpoint configuration");
  }
}

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);

    const imageUrl = searchParams.get("url");

    // ==========================================
    // VALIDATE IMAGE URL
    // ==========================================

    if (!imageUrl) {
      return NextResponse.json(
        { error: "Image URL missing" },
        { status: 400 }
      );
    }

    let parsedUrl;

    try {
      parsedUrl = new URL(imageUrl.trim());
    } catch {
      return NextResponse.json(
        { error: "Invalid image URL" },
        { status: 400 }
      );
    }

    console.log(
      "PROXY REQUEST HOST:",
      parsedUrl.hostname
    );

    console.log(
      "PROXY REQUEST PATH:",
      parsedUrl.pathname
    );

    // ==========================================
    // VALIDATE APPWRITE HOST
    // ==========================================

    if (
      parsedUrl.protocol !== "https:" ||
      parsedUrl.username ||
      parsedUrl.password ||
      !ALLOWED_ORIGINS.has(parsedUrl.origin)
    ) {
      console.error(
        "BLOCKED IMAGE HOST:",
        parsedUrl.hostname
      );

      return NextResponse.json(
        {
          error: "Unapproved Appwrite hostname",
          hostname: parsedUrl.hostname,
        },
        { status: 400 }
      );
    }

    // ==========================================
    // VALIDATE APPWRITE STORAGE PATH
    // ==========================================

    const validPath =
      /^\/v1\/storage\/buckets\/[A-Za-z0-9._-]+\/files\/[A-Za-z0-9._-]+\/(view|preview|download)\/?$/;

    if (!validPath.test(parsedUrl.pathname)) {
      console.error(
        "INVALID STORAGE PATH:",
        parsedUrl.pathname
      );

      return NextResponse.json(
        {
          error: "Invalid Appwrite storage path",
          path: parsedUrl.pathname,
        },
        { status: 400 }
      );
    }

    // ==========================================
    // VALIDATE PROJECT ID
    // ==========================================

    if (!APPWRITE_PROJECT_ID) {
      return NextResponse.json(
        { error: "Appwrite project configuration missing" },
        { status: 500 }
      );
    }

    const requestedProject =
      parsedUrl.searchParams.get("project");

    if (
      requestedProject &&
      requestedProject !== APPWRITE_PROJECT_ID
    ) {
      return NextResponse.json(
        { error: "Invalid Appwrite project" },
        { status: 400 }
      );
    }

    parsedUrl.searchParams.set(
      "project",
      APPWRITE_PROJECT_ID
    );

    parsedUrl.hash = "";

    // ==========================================
    // FETCH IMAGE FROM APPWRITE
    // ==========================================

    const response = await fetch(
      parsedUrl.toString(),
      {
        method: "GET",

        cache: "no-store",

        redirect: "manual",

        signal: AbortSignal.timeout(20000),

        headers: {
          Accept: "image/*",
          "X-Appwrite-Project": APPWRITE_PROJECT_ID,
        },
      }
    );

    // Do not follow unvalidated external redirects
    if (
      response.status >= 300 &&
      response.status < 400
    ) {
      return NextResponse.json(
        {
          error: "Appwrite redirected the image request",
        },
        { status: 502 }
      );
    }

    // ==========================================
    // HANDLE APPWRITE ERRORS
    // ==========================================

    if (!response.ok) {
      console.error(
        "APPWRITE IMAGE ERROR:",
        response.status
      );

      return NextResponse.json(
        {
          error: "Appwrite image retrieval failed",
          status: response.status,
        },
        { status: response.status }
      );
    }

    // ==========================================
    // VALIDATE IMAGE CONTENT
    // ==========================================

    const contentType =
      response.headers.get("content-type") || "";

    const mimeType = contentType
      .split(";")[0]
      .trim()
      .toLowerCase();

    const supportedImages = [
      "image/png",
      "image/jpeg",
      "image/jpg",
      "image/webp",
      "image/gif",
      "image/bmp",
      "image/avif",
      "image/x-png",
    ];

    if (!supportedImages.includes(mimeType)) {
      return NextResponse.json(
        {
          error: "Invalid image content type",
          contentType,
        },
        { status: 415 }
      );
    }

    const buffer = await response.arrayBuffer();

    if (!buffer.byteLength) {
      return NextResponse.json(
        { error: "Image file is empty" },
        { status: 422 }
      );
    }

    // ==========================================
    // RETURN IMAGE
    // ==========================================

    return new Response(buffer, {
      status: 200,

      headers: {
        "Content-Type": contentType,

        "Content-Length": String(buffer.byteLength),

        "Cache-Control": "private, no-store",

        "X-Content-Type-Options": "nosniff",
      },
    });

  } catch (error) {
    console.error("LOGO PROXY ERROR:", error);

    return NextResponse.json(
      {
        error: "Image proxy request failed",
      },
      { status: 500 }
    );
  }
}