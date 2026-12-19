"use client";

import {
  useEffect,
  useState,
} from "react";

import {
  AnimatePresence,
  motion,
  useReducedMotion,
} from "framer-motion";

import {
  ArrowLeft,
  ArrowRight,
  Quote,
  Pause,
  Play,
} from "lucide-react";

import {
  useCollection,
  HomeImage,
  SectionHeading,
  SectionLoading,
} from "./HomeUI";

export default function TestimonialsSection() {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);

  const reducedMotion = useReducedMotion();

  const {
    data: testimonials,
    loading,
  } = useCollection("testimonials", "order");

  const total = testimonials.length;

  useEffect(() => {
    if (
      total < 2 ||
      paused ||
      hovered ||
      reducedMotion
    ) {
      return;
    }

    const timer = setInterval(() => {
      setIndex((previous) => (previous + 1) % total);
    }, 6500);

    return () => clearInterval(timer);
  }, [total, paused, hovered, reducedMotion]);

  if (loading) return <SectionLoading dark />;

  if (!total) return null;

  const current = testimonials[index % total];

  function next() {
    setIndex((previous) => (previous + 1) % total);
  }

  function previous() {
    setIndex(
      (previous) => (previous - 1 + total) % total
    );
  }

  return (
    <section className="relative overflow-hidden bg-[#080d20] py-20 text-white md:py-32">

      <div className="pointer-events-none absolute -left-32 top-0 h-[550px] w-[550px] rounded-full bg-violet-600/20 blur-[140px]" />

      <div className="pointer-events-none absolute -right-32 bottom-0 h-[450px] w-[450px] rounded-full bg-pink-500/10 blur-[130px]" />

      <div className="relative mx-auto max-w-7xl px-5 md:px-10">

        <SectionHeading
          dark
          label="Testimonials"
          title="Hear from our"
          highlight="community."
          description="Personal experiences shared by the people who know BNMI."
        />

        <div
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          className="relative mx-auto max-w-5xl overflow-hidden rounded-[36px] border border-white/10 bg-white/[0.055] p-6 backdrop-blur-xl md:p-12"
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={current.$id}
              initial={
                reducedMotion
                  ? false
                  : { opacity: 0, x: 40 }
              }
              animate={{
                opacity: 1,
                x: 0,
              }}
              exit={{
                opacity: 0,
                x: reducedMotion ? 0 : -40,
              }}
              transition={{
                duration: reducedMotion ? 0 : 0.45,
              }}
              className="grid items-center gap-8 md:grid-cols-[260px_1fr] md:gap-14"
            >
              <div className="relative mx-auto w-full max-w-[260px]">
                <div className="absolute inset-0 rotate-6 rounded-[30px] bg-gradient-to-br from-violet-500 to-pink-500" />

                <div className="relative aspect-square overflow-hidden rounded-[30px] border-4 border-white/10 md:aspect-[4/5]">
                  <HomeImage
                    src={current.imageUrl}
                    alt={current.name}
                    className="h-full w-full object-cover object-top"
                  />
                </div>
              </div>

              <div>
                <Quote
                  size={58}
                  className="mb-5 text-violet-400"
                />

                <blockquote className="text-xl font-medium leading-relaxed text-white md:text-2xl md:leading-[1.7]">
                  “{current.text}”
                </blockquote>

                <div className="mt-8">
                  <h3 className="text-xl font-bold text-white">
                    {current.name}
                  </h3>

                  <p className="mt-2 text-sm text-violet-300">
                    {current.role}
                  </p>
                </div>
              </div>
            </motion.div>
          </AnimatePresence>

          {total > 1 && (
            <div className="mt-10 flex flex-wrap items-center justify-between gap-5 border-t border-white/10 pt-7">

              <div className="flex flex-wrap items-center gap-2">
                {testimonials.map((item, number) => (
                  <button
                    key={item.$id}
                    type="button"
                    aria-label={`Show testimonial ${number + 1}`}
                    aria-current={
                      number === index
                        ? "true"
                        : undefined
                    }
                    onClick={() => setIndex(number)}
                    className={`h-2.5 cursor-pointer rounded-full transition-all duration-300 ${
                      index === number
                        ? "w-9 bg-violet-400"
                        : "w-2.5 bg-white/25"
                    }`}
                  />
                ))}
              </div>

              <div className="flex gap-3">
                {!reducedMotion && (
                  <button
                    type="button"
                    aria-label={
                      paused
                        ? "Play testimonials"
                        : "Pause testimonials"
                    }
                    onClick={() => setPaused(!paused)}
                    className="flex h-12 w-12 cursor-pointer items-center justify-center rounded-full border border-white/15 text-white transition hover:bg-white/10"
                  >
                    {paused ? (
                      <Play size={18} />
                    ) : (
                      <Pause size={18} />
                    )}
                  </button>
                )}

                <button
                  type="button"
                  aria-label="Previous testimonial"
                  onClick={previous}
                  className="flex h-12 w-12 cursor-pointer items-center justify-center rounded-full border border-white/15 text-white transition hover:bg-violet-600"
                >
                  <ArrowLeft size={20} />
                </button>

                <button
                  type="button"
                  aria-label="Next testimonial"
                  onClick={next}
                  className="flex h-12 w-12 cursor-pointer items-center justify-center rounded-full bg-white text-slate-950 transition hover:bg-violet-500 hover:text-white"
                >
                  <ArrowRight size={20} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}