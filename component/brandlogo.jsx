"use client";

import { useState } from "react";

import { useReducedMotion } from "framer-motion";

import {
  Pause,
  Play,
} from "lucide-react";

import {
  useCollection,
  getImageUrl,
  HomeImage,
  Reveal,
} from "./HomeUI";

const BRAND_DATABASE_ID =
  "6986e1c00001cabf9b03";

export default function BrandSlider() {
  const [paused, setPaused] = useState(false);

  const reducedMotion = useReducedMotion();

  const { data } = useCollection(
    "brand_logos",
    "",
    100,
    BRAND_DATABASE_ID
  );

  const brands = data.filter((item) => item.image);

  if (!brands.length) return null;

  const repetitions = Math.max(
    1,
    Math.ceil(10 / brands.length)
  );

  const sliderBrands = Array.from(
    { length: repetitions },
    () => brands
  ).flat();

  return (
    <section className="overflow-hidden border-t border-slate-100 bg-white py-20 md:py-28">

      <style>{`
        @keyframes bnmiBrandScroll {
          from {
            transform: translateX(0);
          }

          to {
            transform: translateX(-50%);
          }
        }

        .bnmi-brand-track {
          display: flex;
          width: max-content;
          animation: bnmiBrandScroll 40s linear infinite;
          will-change: transform;
        }

        .bnmi-brand-track:hover {
          animation-play-state: paused;
        }

        @media (prefers-reduced-motion: reduce) {
          .bnmi-brand-track {
            animation: none;
          }
        }
      `}</style>

      <div className="mx-auto max-w-[1400px] px-5 md:px-10">

        <Reveal className="mb-14 text-center">
          <p className="text-xs font-bold uppercase tracking-[0.25em] text-violet-600">
            Our network
          </p>

          <h2 className="mt-4 text-3xl font-black tracking-tight text-slate-950 md:text-5xl">
            Brands we{" "}

            <span className="bg-gradient-to-r from-violet-600 to-pink-500 bg-clip-text text-transparent">
              work with.
            </span>
          </h2>
        </Reveal>
      </div>

      <div className="relative">

        {!reducedMotion && (
          <>
            <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-16 bg-gradient-to-r from-white to-transparent md:w-40" />

            <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-16 bg-gradient-to-l from-white to-transparent md:w-40" />
          </>
        )}

        {reducedMotion ? (
          <div className="mx-auto flex max-w-7xl flex-wrap justify-center gap-6 px-5">
            {brands.map((brand) => (
              <BrandCard
                key={brand.$id}
                brand={brand}
              />
            ))}
          </div>
        ) : (
          <div
            className="bnmi-brand-track"
            style={{
              animationDuration: `${
                sliderBrands.length * 4
              }s`,
              ...(paused
                ? { animationPlayState: "paused" }
                : {}),
            }}
          >
            {[0, 1].map((group) => (
              <div
                key={group}
                aria-hidden={
                  group === 1 ? true : undefined
                }
                className="flex shrink-0 gap-6 pr-6"
              >
                {sliderBrands.map((brand, index) => (
                  <div
                    key={`${brand.$id}-${index}`}
                    aria-hidden={
                      index >= brands.length
                        ? true
                        : undefined
                    }
                  >
                    <BrandCard brand={brand} />
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>

      {!reducedMotion && (
        <div className="mt-10 text-center">
          <button
            type="button"
            onClick={() => setPaused(!paused)}
            className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-slate-200 px-5 py-2.5 text-sm font-medium text-slate-600 transition hover:border-violet-300 hover:text-violet-700"
          >
            {paused ? (
              <Play size={15} />
            ) : (
              <Pause size={15} />
            )}

            {paused ? "Play" : "Pause"}
          </button>
        </div>
      )}

      <div className="mx-auto mt-14 flex max-w-5xl flex-wrap justify-center gap-x-8 gap-y-4 px-5 text-center text-xs font-bold tracking-[0.15em] text-slate-400 md:text-sm">
        <span>BNMIINDIA.COM</span>
        <span>BNMIINDIA.ORG</span>
        <span>ADVANCEINDIAIT.IN</span>
      </div>
    </section>
  );
}

function BrandCard({ brand }) {
  return (
    <div className="group flex h-[125px] w-[210px] items-center justify-center rounded-[26px] border border-slate-200 bg-white px-7 transition-all duration-500 hover:border-violet-200 hover:bg-violet-50 md:h-[145px] md:w-[250px]">
      <HomeImage
        src={getImageUrl(brand.image)}
        alt={brand.title || "Brand"}
        className="max-h-[85px] w-full object-contain opacity-70 grayscale transition-all duration-500 group-hover:scale-110 group-hover:opacity-100 group-hover:grayscale-0"
      />
    </div>
  );
}