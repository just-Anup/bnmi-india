"use client";

import Link from "next/link";

import {
  motion,
  useReducedMotion,
} from "framer-motion";

import {
  ArrowUp,
  ArrowUpRight,
  MapPin,
  Phone,
  Mail,
  GraduationCap,
  BadgeCheck,
} from "lucide-react";

import {
  useCollection,
  Reveal,
} from "./HomeUI";

const quickLinks = [
  {
    title: "Home",
    href: "/",
  },
  {
    title: "About Us",
    href: "/aboutus",
  },
  {
    title: "Our Courses",
    href: "/#courses",
  },
  {
    title: "Certification",
    href: "/certificate-demo",
  },
  {
    title: "Contact Us",
    href: "/contact",
  },
];

const portalLinks = [
  {
    title: "Institute Login",
    href: "/login/institute",
  },
  {
    title: "Student Login",
    href: "/student/login",
  },
  {
    title: "Franchise Application",
    href: "/franchise/signup",
  },
  {
    title: "Verification",
    href: "/verify/verification",
  },
];

export default function Footer() {
  const { data } = useCollection(
    "website",
    "",
    1
  );

  const website = data[0] || {};

  const reducedMotion = useReducedMotion();

  function scrollToTop() {
    window.scrollTo({
      top: 0,
      behavior: reducedMotion ? "auto" : "smooth",
    });
  }

  return (
    <footer className="relative overflow-hidden bg-[#060b1b] text-white">

      <div className="pointer-events-none absolute -bottom-64 -left-52 h-[600px] w-[600px] rounded-full bg-violet-600/15 blur-[150px]" />

      <div className="relative mx-auto max-w-[1400px] px-5 pt-16 md:px-10 md:pt-24">

        {/* FRANCHISE BANNER */}

        <Reveal>
          <div className="relative overflow-hidden rounded-[35px] bg-gradient-to-br from-violet-700 via-purple-600 to-fuchsia-600 px-7 py-12 md:px-16 md:py-20">

            <motion.div
              animate={
                reducedMotion
                  ? {}
                  : {
                      x: [0, 45, 0],
                      y: [0, -30, 0],
                      scale: [1, 1.15, 1],
                    }
              }
              transition={{
                duration: 9,
                repeat: Infinity,
                ease: "easeInOut",
              }}
              className="pointer-events-none absolute -right-20 -top-20 h-[350px] w-[350px] rounded-full bg-white/15 blur-3xl"
            />

            <div className="pointer-events-none absolute -bottom-48 right-10 h-[450px] w-[450px] rounded-full border border-white/15" />

            <div className="pointer-events-none absolute -bottom-36 right-24 h-[340px] w-[340px] rounded-full border border-white/15" />

            <div className="relative flex flex-col items-start justify-between gap-10 lg:flex-row lg:items-center">

              <div className="max-w-2xl">
                <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-xs font-bold uppercase tracking-[0.18em]">
                  <GraduationCap size={17} />

                  Franchise opportunities
                </div>

                <h2 className="text-4xl font-black leading-tight tracking-tight md:text-5xl lg:text-6xl">
                  Start your own
                  <br />
                  institute with BNMI.
                </h2>

                <p className="mt-5 max-w-xl text-base leading-8 text-violet-100">
                  Join our education network and bring
                  new learning opportunities to your
                  community.
                </p>
              </div>

              <div className="flex w-full flex-col gap-4 sm:w-auto sm:flex-row lg:flex-col">
                <Link
                  href="/franchise/signup"
                  className="group inline-flex items-center justify-center gap-3 whitespace-nowrap rounded-full bg-white px-8 py-4 font-bold text-violet-700 shadow-xl transition duration-300 hover:-translate-y-1 hover:shadow-2xl"
                >
                  Apply for Franchise

                  <ArrowUpRight
                    size={21}
                    className="transition-transform group-hover:rotate-12"
                  />
                </Link>

                <Link
                  href="/contact"
                  className="inline-flex items-center justify-center gap-3 rounded-full border border-white/40 px-8 py-4 font-semibold text-white transition hover:bg-white/15"
                >
                  Contact Us

                  <Phone size={18} />
                </Link>
              </div>
            </div>
          </div>
        </Reveal>

        {/* MAIN FOOTER */}

        <div className="grid gap-12 py-20 sm:grid-cols-2 lg:grid-cols-[1.4fr_0.8fr_1fr_1.2fr]">

          {/* BRAND */}

          <Reveal>
            <Link
              href="/"
              className="inline-flex items-center gap-3"
            >
              {website.logoUrl ? (
                <img
                  src={website.logoUrl}
                  alt={website.siteName || "BNMI India"}
                  className="h-16 max-w-[220px] object-contain"
                />
              ) : (
                <>
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-pink-500">
                    <GraduationCap size={30} />
                  </div>

                  <span className="text-3xl font-black">
                    BNMI
                  </span>
                </>
              )}
            </Link>

            <h3 className="mt-6 text-lg font-bold leading-7 text-white">
              Bharat National Multimedia Institute
            </h3>

            <p className="mt-4 max-w-sm whitespace-pre-line text-sm leading-7 text-slate-400">
              {website.footerAboutText}
            </p>

            <Link
              href="/verify/verification"
              className="mt-7 inline-flex items-center gap-2 rounded-full border border-violet-400/30 bg-violet-500/10 px-5 py-3 text-sm font-semibold text-violet-300 transition hover:bg-violet-600 hover:text-white"
            >
              <BadgeCheck size={20} />

              Student Verification
            </Link>
          </Reveal>

          {/* QUICK LINKS */}

          <Reveal delay={0.1}>
            <h3 className="mb-7 text-lg font-bold">
              Quick Links
            </h3>

            <ul className="space-y-5">
              {quickLinks.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="group inline-flex items-center gap-2 text-sm text-slate-400 transition hover:translate-x-1 hover:text-violet-300"
                  >
                    <ArrowUpRight
                      size={15}
                      className="text-violet-500"
                    />

                    {item.title}
                  </Link>
                </li>
              ))}
            </ul>
          </Reveal>

          {/* PORTALS */}

          <Reveal delay={0.2}>
            <h3 className="mb-7 text-lg font-bold">
              Student & Institute
            </h3>

            <ul className="space-y-5">
              {portalLinks.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="inline-flex items-center gap-2 text-sm text-slate-400 transition hover:translate-x-1 hover:text-violet-300"
                  >
                    <ArrowUpRight
                      size={15}
                      className="text-violet-500"
                    />

                    {item.title}
                  </Link>
                </li>
              ))}
            </ul>
          </Reveal>

          {/* CONTACT */}

          <Reveal delay={0.3}>
            <h3 className="mb-7 text-lg font-bold">
              Get in touch
            </h3>

            <div className="space-y-6">

              {website.footerAddress && (
                <div className="flex items-start gap-4">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/5 text-violet-400">
                    <MapPin size={21} />
                  </div>

                  <div>
                    <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Address
                    </p>

                    <p className="whitespace-pre-line text-sm leading-7 text-slate-300">
                      {website.footerAddress}
                    </p>
                  </div>
                </div>
              )}

              {website.footerPhone && (
                <div className="flex items-start gap-4">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/5 text-violet-400">
                    <Phone size={20} />
                  </div>

                  <div>
                    <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Call Us
                    </p>

                    <a
                      href={`tel:${String(
                        website.footerPhone
                      ).replace(/[^\d+]/g, "")}`}
                      className="text-sm text-slate-300 transition hover:text-violet-300"
                    >
                      {website.footerPhone}
                    </a>
                  </div>
                </div>
              )}

              {website.footerEmail && (
                <div className="flex items-start gap-4">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/5 text-violet-400">
                    <Mail size={20} />
                  </div>

                  <div className="min-w-0">
                    <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Email
                    </p>

                    <a
                      href={`mailto:${website.footerEmail}`}
                      className="break-all text-sm text-slate-300 transition hover:text-violet-300"
                    >
                      {website.footerEmail}
                    </a>
                  </div>
                </div>
              )}
            </div>
          </Reveal>
        </div>

        {/* COPYRIGHT */}

        <div className="flex flex-col items-center justify-between gap-5 border-t border-white/10 py-8 sm:flex-row">

          <p className="text-center text-sm text-slate-500 sm:text-left">
            © {new Date().getFullYear()} BNMI India.
            All rights reserved.
          </p>

          <button
            type="button"
            onClick={scrollToTop}
            className="group flex cursor-pointer items-center gap-3 text-sm font-medium text-slate-400 transition hover:text-white"
          >
            Back to top

            <span className="flex h-12 w-12 items-center justify-center rounded-full border border-white/15 bg-white/5 transition-all duration-300 group-hover:-translate-y-1 group-hover:bg-violet-600">
              <ArrowUp size={20} />
            </span>
          </button>
        </div>
      </div>
    </footer>
  );
}