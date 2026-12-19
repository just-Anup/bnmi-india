"use client";

import { useRef } from "react";

import {
  motion,
  useReducedMotion,
} from "framer-motion";

import {
  ArrowLeft,
  ArrowRight,
  MapPin,
  Building2,
} from "lucide-react";

import {
  useCollection,
  HomeImage,
  Reveal,
  SectionLoading,
} from "./HomeUI";

export default function ServicesSection() {
  const sliderRef = useRef(null);

  const reducedMotion = useReducedMotion();

  const {
    data: services,
    loading,
  } = useCollection("services", "order");

  // SLIDER NAVIGATION

  function scrollSlider(direction) {
    const slider = sliderRef.current;

    if (!slider) return;

    const card = slider.firstElementChild;

    if (!card) return;

    const gap =
      parseFloat(window.getComputedStyle(slider).columnGap) || 16;

    const distance =
      card.getBoundingClientRect().width + gap;

    slider.scrollBy({
      left: direction * distance,
      behavior: reducedMotion ? "instant" : "smooth",
    });
  }

  if (loading) {
    return <SectionLoading dark />;
  }

  if (!services.length) return null;

  return (
    <section className="relative overflow-hidden bg-[#060b1b] py-16 text-white md:py-24">

      {/* BACKGROUND LIGHTS */}

      <div className="pointer-events-none absolute -left-48 top-20 h-[500px] w-[500px] rounded-full bg-violet-600/15 blur-[130px]" />

      <div className="pointer-events-none absolute -right-48 bottom-0 h-[450px] w-[450px] rounded-full bg-blue-600/10 blur-[120px]" />

      <div className="relative mx-auto max-w-[1400px] px-5 md:px-10">

        {/* SECTION HEADER */}

        <Reveal>
          <div className="mb-10 flex flex-col justify-between gap-8 md:flex-row md:items-end">

            <div>

              {/* SECTION BADGE */}

              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-violet-400/20 bg-violet-400/10 px-4 py-2 text-xs font-bold uppercase tracking-[0.2em] text-violet-300">
                <Building2 size={16} />

                Our network
              </div>

              {/* HEADING */}

              <h2 className="text-4xl font-black leading-tight tracking-tight md:text-6xl">
                Explore our

                <br />

                <span className="bg-gradient-to-r from-violet-400 to-pink-400 bg-clip-text text-transparent">
                  Top Institutes
                </span>
              </h2>

              {/* DESCRIPTION */}

              <p className="mt-5 max-w-xl leading-7 text-slate-400">
                Discover the institutes that are bringing
                practical education and new learning
                opportunities to their communities.
              </p>

            </div>

            {/* SLIDER BUTTONS */}

            <div className="flex gap-3">

              <motion.button
                type="button"
                aria-label="Previous institutes"
                onClick={() => scrollSlider(-1)}
                whileHover={
                  reducedMotion ? {} : { scale: 1.1 }
                }
                whileTap={
                  reducedMotion ? {} : { scale: 0.9 }
                }
                className="flex h-12 w-12 cursor-pointer items-center justify-center rounded-full border border-white/15 bg-white/5 transition-colors duration-300 hover:border-violet-500 hover:bg-violet-600"
              >
                <ArrowLeft size={20} />
              </motion.button>

              <motion.button
                type="button"
                aria-label="Next institutes"
                onClick={() => scrollSlider(1)}
                whileHover={
                  reducedMotion ? {} : { scale: 1.1 }
                }
                whileTap={
                  reducedMotion ? {} : { scale: 0.9 }
                }
                className="flex h-12 w-12 cursor-pointer items-center justify-center rounded-full bg-white text-slate-950 transition-colors duration-300 hover:bg-violet-500 hover:text-white"
              >
                <ArrowRight size={20} />
              </motion.button>

            </div>
          </div>
        </Reveal>

        {/* INSTITUTE SLIDER */}

        <div
          ref={sliderRef}
          className="
            flex
            snap-x
            snap-mandatory
            gap-4
            overflow-x-auto
            pb-8
            pt-4
            [scrollbar-width:none]
            [&::-webkit-scrollbar]:hidden
          "
        >
          {services.map((item, index) => (
            <motion.article
              key={item.$id}
              initial={
                reducedMotion
                  ? false
                  : {
                      opacity: 0,
                      y: 35,
                    }
              }
              whileInView={{
                opacity: 1,
                y: 0,
              }}
              viewport={{
                once: true,
                amount: 0.1,
              }}
              transition={{
                duration: 0.5,
                delay: (index % 6) * 0.08,
                ease: "easeOut",
              }}
              whileHover={
                reducedMotion
                  ? {}
                  : {
                      y: -8,
                      transition: {
                        duration: 0.25,
                        delay: 0,
                      },
                    }
              }
              className="
                group
                flex
                w-[calc((100%_-_1rem)/2)]
                shrink-0
                snap-start
                flex-col
                overflow-hidden
                rounded-[20px]
                border
                border-white/10
                bg-white/[0.05]
                transition-colors
                duration-300
                hover:border-violet-400/50
                hover:bg-white/[0.08]
                md:w-[calc((100%_-_2rem)/3)]
                lg:w-[calc((100%_-_4rem)/5)]
                xl:w-[calc((100%_-_5rem)/6)]
              "
            >
              {/* INSTITUTE IMAGE */}

              <div className="relative h-[130px] w-full shrink-0 overflow-hidden md:h-[150px]">

                <HomeImage
                  src={item.imageUrl}
                  alt={item.title}
                  className="h-full w-full object-cover transition-transform duration-700 ease-out motion-safe:group-hover:scale-110"
                />

                {/* IMAGE GRADIENT */}

                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#10162b] via-transparent to-transparent" />

                {/* STATE BADGE */}

                {item.state && (
                  <div className="absolute left-2 top-2 flex max-w-[90%] items-center gap-1 rounded-full border border-white/20 bg-black/40 px-2.5 py-1 text-[10px] font-semibold text-white backdrop-blur-md">

                    <MapPin
                      size={12}
                      className="shrink-0 text-violet-300"
                    />

                    <span className="truncate">
                      {item.state}
                    </span>

                  </div>
                )}

                {/* INSTITUTE NUMBER */}

                <div className="absolute bottom-3 right-3 flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 bg-white/15 text-xs font-bold text-white backdrop-blur-lg transition-colors duration-300 group-hover:bg-violet-600">

                  {String(index + 1).padStart(2, "0")}

                </div>

              </div>

              {/* INSTITUTE DETAILS */}

              <div className="flex flex-1 flex-col p-4">

                {/* INSTITUTE NAME */}

                <h3 className="line-clamp-2 text-sm font-bold leading-snug text-white transition-colors duration-300 group-hover:text-violet-300 md:text-base">
                  {item.title}
                </h3>

                {/* INSTITUTE DESCRIPTION */}

                <p className="mt-2 line-clamp-3 text-xs leading-5 text-slate-400">
                  {item.description}
                </p>

                {/* ANIMATED BOTTOM LINE */}

                <div className="mt-auto pt-5">

                  <div className="h-[3px] w-8 rounded-full bg-gradient-to-r from-violet-500 to-pink-500 transition-all duration-500 group-hover:w-full" />

                </div>

              </div>

            </motion.article>
          ))}
        </div>

      </div>
    </section>
  );
}