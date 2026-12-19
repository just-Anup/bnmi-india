"use client";

import { useRef } from "react";

import {
  motion,
  useReducedMotion,
} from "framer-motion";

import {
  ArrowLeft,
  ArrowRight,
  BriefcaseBusiness,
} from "lucide-react";

import {
  useCollection,
  HomeImage,
  getImageUrl,
  MEDIA_BUCKET,
  SectionHeading,
  SectionLoading,
} from "./HomeUI";

const BUCKET_ID =
  process.env.NEXT_PUBLIC_APPWRITE_BUCKET_ID ||
  MEDIA_BUCKET;

export default function TeamSection() {
  const sliderRef = useRef(null);

  const reducedMotion = useReducedMotion();

  const {
    data: team,
    loading,
  } = useCollection("team", "order");

  function moveSlider(direction) {
    const slider = sliderRef.current;

    if (!slider) return;

    const width =
      slider.firstElementChild
        ?.getBoundingClientRect().width || 310;

    slider.scrollBy({
      left: direction * (width + 24),
      behavior: reducedMotion ? "auto" : "smooth",
    });
  }

  if (loading) return <SectionLoading />;

  if (!team.length) return null;

  return (
    <section className="relative overflow-hidden bg-[#f8f9ff] py-20 md:py-32">

      <div className="pointer-events-none absolute right-0 top-0 h-[450px] w-[450px] rounded-full bg-purple-100/70 blur-[120px]" />

      <div className="relative mx-auto max-w-[1400px] px-5 md:px-10">

        <SectionHeading
          label="Our team"
          title="The people behind"
          highlight="BNMI."
          description="Meet the people who support our students, institutes and educational programmes."
        />

        <div
          ref={sliderRef}
          className="flex snap-x snap-mandatory gap-6 overflow-x-auto pb-8 pt-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {team.map((member, index) => (
            <motion.article
              key={member.$id}
              initial={
                reducedMotion
                  ? false
                  : {
                      opacity: 0,
                      y: 45,
                    }
              }
              whileInView={{
                opacity: 1,
                y: 0,
              }}
              viewport={{ once: true }}
              transition={{
                duration: 0.6,
                delay: (index % 4) * 0.08,
              }}
              whileHover={
                reducedMotion ? {} : { y: -8 }
              }
              className="group w-[82%] shrink-0 snap-start rounded-[32px] border border-slate-200 bg-white p-3 shadow-sm transition-shadow duration-500 hover:shadow-2xl hover:shadow-violet-100 sm:w-[47%] lg:w-[31%] xl:w-[23.5%]"
            >
              <div className="relative aspect-[4/5] overflow-hidden rounded-[24px] bg-slate-100">
                <HomeImage
                  src={getImageUrl(
                    member.imageUrl,
                    BUCKET_ID
                  )}
                  alt={member.name}
                  className="h-full w-full object-cover object-top transition-transform duration-700 group-hover:scale-110"
                />

                <div className="absolute inset-0 bg-gradient-to-t from-violet-950/50 via-transparent to-transparent opacity-60 transition-opacity duration-500 group-hover:opacity-100" />

                {member.experience && (
                  <div className="absolute bottom-4 left-4 right-4 flex items-center gap-2 rounded-2xl border border-white/20 bg-black/35 px-4 py-3 text-xs font-semibold text-white backdrop-blur-md">
                    <BriefcaseBusiness size={17} />

                    {member.experience}
                  </div>
                )}
              </div>

              <div className="px-3 pb-5 pt-6 text-center">
                <h3 className="text-xl font-bold tracking-tight text-slate-950 transition-colors group-hover:text-violet-700">
                  {member.name}
                </h3>

                <p className="mt-2 text-sm font-medium text-slate-500">
                  {member.role}
                </p>

                <div className="mx-auto mt-5 h-1 w-8 rounded-full bg-gradient-to-r from-violet-600 to-pink-500 transition-all duration-500 group-hover:w-20" />
              </div>
            </motion.article>
          ))}
        </div>

        {team.length > 1 && (
          <div className="mt-6 flex justify-center gap-4">
            <button
              type="button"
              aria-label="Previous team members"
              onClick={() => moveSlider(-1)}
              className="flex h-14 w-14 cursor-pointer items-center justify-center rounded-full border border-slate-200 bg-white text-slate-900 shadow-sm transition hover:border-violet-600 hover:bg-violet-600 hover:text-white"
            >
              <ArrowLeft size={22} />
            </button>

            <button
              type="button"
              aria-label="Next team members"
              onClick={() => moveSlider(1)}
              className="flex h-14 w-14 cursor-pointer items-center justify-center rounded-full bg-slate-950 text-white shadow-lg transition hover:bg-violet-600"
            >
              <ArrowRight size={22} />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}