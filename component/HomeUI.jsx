"use client";

import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { databases, storage } from "@/lib/appwrite";
import { Query } from "appwrite";
import { ImageIcon } from "lucide-react";

const DATABASE_ID =
  process.env.NEXT_PUBLIC_APPWRITE_DATABASE_ID;

export const MEDIA_BUCKET = "6986e8a4001925504f6b";

const requests = new Map();

export function useCollection(
  collection,
  order = "",
  limit = 100,
  databaseId = DATABASE_ID
) {
  const [result, setResult] = useState({
    data: [],
    loading: true,
    error: false,
  });

  useEffect(() => {
    let active = true;

    async function loadData() {
      try {
        if (!databases || !databaseId) {
          throw new Error("Appwrite configuration missing");
        }

        const queries = [Query.limit(limit)];

        if (order) {
          queries.push(Query.orderAsc(order));
        }

        const key = JSON.stringify([
          databaseId,
          collection,
          queries,
        ]);

        if (!requests.has(key)) {
          const request = databases
            .listDocuments(
              databaseId,
              collection,
              queries
            )
            .finally(() => {
              requests.delete(key);
            });

          requests.set(key, request);
        }

        const response = await requests.get(key);

        if (active) {
          setResult({
            data: response.documents || [],
            loading: false,
            error: false,
          });
        }
      } catch (error) {
        console.error(
          `${collection} loading failed:`,
          error
        );

        if (active) {
          setResult({
            data: [],
            loading: false,
            error: true,
          });
        }
      }
    }

    loadData();

    return () => {
      active = false;
    };
  }, [collection, order, limit, databaseId]);

  return result;
}

export function getImageUrl(
  image,
  bucket = MEDIA_BUCKET
) {
  if (!image) return "";

  if (
    typeof image === "string" &&
    /^(https?:\/\/|\/|data:image\/)/i.test(image)
  ) {
    return image;
  }

  const id =
    typeof image === "object"
      ? image.$id || image.fileId || image.id
      : image;

  if (!id || !bucket) return "";

  try {
    return String(storage.getFileView(bucket, id));
  } catch {
    return "";
  }
}

export function HomeImage({
  src,
  alt = "",
  className = "",
  loading = "lazy",
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        className={`${className} flex items-center justify-center bg-slate-100`}
        role="img"
        aria-label={alt || "Image unavailable"}
      >
        <ImageIcon
          size={34}
          className="text-slate-300"
        />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={loading}
      className={className}
      onError={() => setFailed(true)}
    />
  );
}

export function Reveal({
  children,
  delay = 0,
  className = "",
  direction = "up",
}) {
  const reducedMotion = useReducedMotion();

  const positions = {
    up: { y: 35, x: 0 },
    left: { x: -35, y: 0 },
    right: { x: 35, y: 0 },
    down: { y: -35, x: 0 },
  };

  return (
    <motion.div
      initial={
        reducedMotion
          ? false
          : {
              opacity: 0,
              ...positions[direction],
            }
      }
      whileInView={{
        opacity: 1,
        x: 0,
        y: 0,
      }}
      viewport={{
        once: true,
        amount: 0.12,
      }}
      transition={{
        duration: 0.7,
        delay,
        ease: [0.22, 1, 0.36, 1],
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function SectionHeading({
  label,
  title,
  highlight,
  description,
  dark = false,
}) {
  return (
    <Reveal className="mx-auto mb-14 max-w-3xl text-center">
      <div
        className={`mb-5 inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-bold uppercase tracking-[0.18em] ${
          dark
            ? "border-violet-400/25 bg-violet-400/10 text-violet-300"
            : "border-violet-200 bg-violet-50 text-violet-700"
        }`}
      >
        <span className="h-2 w-2 rounded-full bg-violet-500" />

        {label}
      </div>

      <h2
        className={`text-4xl font-black leading-[1.1] tracking-tight md:text-5xl lg:text-6xl ${
          dark ? "text-white" : "text-slate-950"
        }`}
      >
        {title}{" "}

        <span className="bg-gradient-to-r from-violet-600 via-purple-500 to-pink-500 bg-clip-text text-transparent">
          {highlight}
        </span>
      </h2>

      {description && (
        <p
          className={`mx-auto mt-5 max-w-2xl text-base leading-8 md:text-lg ${
            dark ? "text-slate-400" : "text-slate-500"
          }`}
        >
          {description}
        </p>
      )}
    </Reveal>
  );
}

export function SectionLoading({
  dark = false,
}) {
  return (
    <div
      role="status"
      aria-label="Loading content"
      className={`px-6 py-20 ${
        dark ? "bg-[#080d20]" : "bg-white"
      }`}
    >
      <div className="mx-auto grid max-w-7xl gap-6 md:grid-cols-3">
        {[1, 2, 3].map((item) => (
          <div
            key={item}
            className={`h-72 rounded-[28px] motion-safe:animate-pulse ${
              dark ? "bg-white/5" : "bg-slate-100"
            }`}
          />
        ))}
      </div>
    </div>
  );
}