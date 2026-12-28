"use client";

import {
  useEffect,
  useRef,
  useState,
} from "react";

import {
  motion,
  useInView,
  useReducedMotion,
} from "framer-motion";

import {
  Building2,
  BookOpen,
  GraduationCap,
  Star,
} from "lucide-react";

// ==========================================
// STATISTICS DATA
// ==========================================

const stats = [
  {
    number: 7687,
    label: "Institutes",
    icon: Building2,
    gradient: "from-violet-500 to-purple-600",
  },

  {
    number: 1235,
    label: "Courses",
    icon: BookOpen,
    gradient: "from-blue-500 to-cyan-500",
  },

  {
    number: 151053,
    label: "Students",
    icon: GraduationCap,
    gradient: "from-pink-500 to-rose-500",
  },

  {
    number: 19728,
    label: "Reviews",
    icon: Star,
    gradient: "from-amber-400 to-orange-500",
  },
];

// ==========================================
// ANIMATED NUMBER COUNTER
// ==========================================

function AnimatedCounter({
  number,
  duration = 2500,
}) {
  const ref = useRef(null);

  const [count, setCount] = useState(0);

  const reducedMotion = useReducedMotion();

  const isInView = useInView(ref, {
    once: true,
    amount: 0.3,
  });

  useEffect(() => {
    if (!isInView || reducedMotion) {
      return;
    }

    let animationFrame;
    let startTime = null;

    function animate(timestamp) {
      if (startTime === null) {
        startTime = timestamp;
      }

      const elapsed =
        timestamp - startTime;

      const progress = Math.min(
        elapsed / duration,
        1
      );

      // Smooth ease-out animation

      const easedProgress =
        1 - Math.pow(1 - progress, 3);

      const currentValue = Math.round(
        number * easedProgress
      );

      setCount(currentValue);

      if (progress < 1) {
        animationFrame =
          requestAnimationFrame(animate);
      }
    }

    animationFrame =
      requestAnimationFrame(animate);

    // Stop animation when leaving the page.

    return () => {
      cancelAnimationFrame(animationFrame);
    };

  }, [
    isInView,
    number,
    duration,
    reducedMotion,
  ]);

  return (
    <span ref={ref}>
      {(reducedMotion ? number : count)
        .toLocaleString("en-IN")}
    </span>
  );
}

// ==========================================
// MAIN STATISTICS SECTION
// ==========================================

export default function StatsSection() {
  const reducedMotion = useReducedMotion();

  return (
    <section className="relative overflow-hidden bg-[#080d20] py-20 md:py-28">

      {/* BACKGROUND GLOW */}

      <div
        className="
          pointer-events-none
          absolute
          left-1/2
          top-1/2
          h-[500px]
          w-[800px]
          -translate-x-1/2
          -translate-y-1/2
          rounded-full
          bg-violet-600/15
          blur-[140px]
        "
      />

      {/* BACKGROUND GRID */}

      <div
        className="
          pointer-events-none
          absolute
          inset-0
          opacity-[0.045]
        "
        style={{
          backgroundImage:
            "linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)",

          backgroundSize: "45px 45px",
        }}
      />

      <div className="relative mx-auto max-w-[1400px] px-5 md:px-10">

        {/* SECTION HEADING */}

        <motion.div
          initial={
            reducedMotion
              ? false
              : {
                  opacity: 0,
                  y: 25,
                }
          }

          whileInView={{
            opacity: 1,
            y: 0,
          }}

          viewport={{
            once: true,
          }}

          className="mb-14 text-center"
        >
          <p
            className="
              mb-4
              text-xs
              font-bold
              uppercase
              tracking-[0.28em]
              text-violet-400
            "
          >
            BNMI in numbers
          </p>

          <h2
            className="
              text-4xl
              font-black
              tracking-tight
              text-white
              md:text-5xl
            "
          >
            Our growing community
          </h2>
        </motion.div>

        {/* STATISTICS CARDS */}

        <div className="grid grid-cols-2 gap-3 md:gap-6 lg:grid-cols-4">

          {stats.map((item, index) => {
            const Icon = item.icon;

            return (
              <motion.div
                key={item.label}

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

                viewport={{
                  once: true,
                }}

                transition={{
                  duration: 0.6,
                  delay: index * 0.12,
                }}

                whileHover={
                  reducedMotion
                    ? {}
                    : {
                        y: -10,
                      }
                }

                className="
                  group
                  relative
                  overflow-hidden
                  rounded-[26px]
                  border
                  border-white/10
                  bg-white/[0.045]
                  px-2
                  py-8
                  text-center
                  backdrop-blur-md
                  transition-colors
                  hover:border-violet-400/40
                  md:rounded-[32px]
                  md:px-5
                  md:py-12
                "
              >

                {/* ICON */}

                <div
                  className={`
                    mx-auto
                    mb-6
                    flex
                    h-14
                    w-14
                    items-center
                    justify-center
                    rounded-2xl
                    bg-gradient-to-br
                    ${item.gradient}
                    text-white
                    shadow-xl
                    transition-transform
                    duration-500
                    group-hover:rotate-12
                    group-hover:scale-110
                    md:h-16
                    md:w-16
                  `}
                >
                  <Icon size={28} />
                </div>

                {/* ANIMATED NUMBER */}

                <div
                  className="
                    text-[clamp(1.45rem,3.4vw,3.5rem)]
                    font-black
                    tracking-tight
                    text-white
                  "
                >
                  <AnimatedCounter
                    number={item.number}
                    duration={2500}
                  />

                  <span className="text-violet-400">
                    +
                  </span>
                </div>

                {/* LABEL */}

                <p className="mt-3 text-sm font-medium text-slate-400 md:text-lg">
                  {item.label}
                </p>

                {/* HOVER BORDER */}

                <div
                  className={`
                    absolute
                    inset-x-0
                    bottom-0
                    h-1
                    origin-left
                    scale-x-0
                    bg-gradient-to-r
                    ${item.gradient}
                    transition-transform
                    duration-500
                    group-hover:scale-x-100
                  `}
                />

              </motion.div>
            );
          })}

        </div>

      </div>
    </section>
  );
}