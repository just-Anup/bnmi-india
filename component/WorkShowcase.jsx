"use client";

import {
  useMemo,
  useState,
} from "react";

import Link from "next/link";

import {
  AnimatePresence,
  motion,
  useReducedMotion,
} from "framer-motion";

import {
  ArrowUpRight,
  Search,
  BookOpen,
  ChevronDown,
  X,
} from "lucide-react";

import {
  useCollection,
  getImageUrl,
  HomeImage,
  SectionHeading,
  SectionLoading,
  Reveal,
} from "./HomeUI";

export default function WorkShowcase() {
  const [search, setSearch] = useState("");
  const [visible, setVisible] = useState(6);

  const reducedMotion = useReducedMotion();

  const {
    data: categories,
    loading,
    error,
  } = useCollection(
    "course_categories",
    "$createdAt"
  );

  const filtered = useMemo(() => {
    const value = search.trim().toLowerCase();

    return categories.filter((item) => {
      const text = [
        item.name,
        item.subtitle,
        item.slug,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return text.includes(value);
    });
  }, [categories, search]);

  if (loading) return <SectionLoading />;

  return (
    <section className="relative overflow-hidden bg-white py-20 md:py-32">

      <div className="pointer-events-none absolute -left-52 top-32 h-[500px] w-[500px] rounded-full bg-violet-100/60 blur-[120px]" />

      <div className="relative mx-auto max-w-[1400px] px-5 md:px-10">

        <SectionHeading
          label="Explore courses"
          title="Find your next"
          highlight="skill."
          description="Browse our course categories and choose a learning path that matches your interests and career goals."
        />

        {/* SEARCH BAR */}

        <Reveal className="mx-auto mb-14 max-w-2xl">
          <div className="flex items-center gap-4 rounded-full border border-slate-200 bg-white px-6 py-4 shadow-xl shadow-slate-200/50 transition focus-within:border-violet-400 focus-within:ring-4 focus-within:ring-violet-100">
            <Search
              size={23}
              className="shrink-0 text-violet-600"
            />

            <input
              type="search"
              aria-label="Search course categories"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setVisible(6);
              }}
              placeholder="Search course categories..."
              className="min-w-0 flex-1 bg-transparent text-base text-slate-900 outline-none placeholder:text-slate-400"
            />

            {search && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setSearch("");
                  setVisible(6);
                }}
                className="cursor-pointer rounded-full bg-slate-100 p-2 text-slate-500"
              >
                <X size={17} />
              </button>
            )}
          </div>
        </Reveal>

        {/* COURSE CARDS */}

        <motion.div
          layout={!reducedMotion}
          className="grid gap-7 sm:grid-cols-2 lg:grid-cols-3"
        >
          <AnimatePresence mode="popLayout">
            {filtered
              .slice(0, visible)
              .map((item, index) => (
                <motion.article
                  key={item.$id}
                  layout={!reducedMotion}
                  initial={
                    reducedMotion
                      ? false
                      : {
                          opacity: 0,
                          y: 40,
                          scale: 0.96,
                        }
                  }
                  whileInView={{
                    opacity: 1,
                    y: 0,
                    scale: 1,
                  }}
                  viewport={{
                    once: true,
                    amount: 0.1,
                  }}
                  exit={{
                    opacity: 0,
                    scale: 0.95,
                  }}
                  transition={{
                    duration: 0.45,
                    delay: (index % 3) * 0.06,
                  }}
                  className="group"
                >
                  <Link
                    href={`/courses/${item.slug}`}
                    className="block h-full overflow-hidden rounded-[30px] border border-slate-200 bg-white shadow-sm transition-all duration-500 hover:-translate-y-2 hover:border-violet-200 hover:shadow-2xl hover:shadow-violet-100"
                  >
                    <div className="relative aspect-[16/10] overflow-hidden bg-slate-100">
                      <HomeImage
                        src={getImageUrl(item.imageId)}
                        alt={item.name}
                        className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-110"
                      />

                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/40 to-transparent" />

                      <div className="absolute left-5 top-5 flex items-center gap-2 rounded-full bg-white/90 px-4 py-2 text-xs font-bold text-slate-900 backdrop-blur-md">
                        <BookOpen
                          size={15}
                          className="text-violet-600"
                        />

                        Course category
                      </div>

                      <div className="absolute bottom-5 right-5 flex h-14 w-14 items-center justify-center rounded-full bg-white text-slate-950 shadow-lg transition-all duration-500 group-hover:rotate-12 group-hover:bg-violet-600 group-hover:text-white">
                        <ArrowUpRight size={26} />
                      </div>
                    </div>

                    <div className="p-7">
                      <h3 className="text-2xl font-bold tracking-tight text-slate-950 transition-colors group-hover:text-violet-700">
                        {item.name}
                      </h3>

                      <p className="mt-3 text-sm leading-7 text-slate-500">
                        {item.subtitle}
                      </p>

                      <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-5">
                        <span className="text-sm font-bold text-violet-600">
                          Explore courses
                        </span>

                        <ArrowUpRight
                          size={20}
                          className="text-violet-500 transition-transform group-hover:translate-x-1 group-hover:-translate-y-1"
                        />
                      </div>
                    </div>
                  </Link>
                </motion.article>
              ))}
          </AnimatePresence>
        </motion.div>

        {/* EMPTY STATE */}

        {!filtered.length && (
          <div className="rounded-[30px] bg-slate-50 px-6 py-16 text-center">
            <BookOpen
              size={45}
              className="mx-auto mb-5 text-violet-400"
            />

            <h3 className="text-xl font-bold text-slate-900">
              {error
                ? "Courses are temporarily unavailable"
                : search
                  ? "No matching courses found"
                  : "No course categories available"}
            </h3>

            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="mt-5 cursor-pointer font-semibold text-violet-600"
              >
                Clear search
              </button>
            )}
          </div>
        )}

        {/* SHOW MORE */}

        {visible < filtered.length && (
          <div className="mt-14 text-center">
            <button
              type="button"
              onClick={() =>
                setVisible((previous) => previous + 6)
              }
              className="group inline-flex cursor-pointer items-center gap-3 rounded-full bg-slate-950 px-8 py-4 font-semibold text-white transition-all duration-300 hover:-translate-y-1 hover:bg-violet-600"
            >
              Show more courses

              <ChevronDown
                size={19}
                className="transition-transform group-hover:translate-y-1"
              />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}