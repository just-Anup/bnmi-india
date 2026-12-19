"use client";

import {
  useEffect,
  useRef,
  useState,
} from "react";

import Link from "next/link";

import {
  AnimatePresence,
  motion,
} from "framer-motion";

import {
  ArrowUpRight,
  Building2,
  ChevronDown,
  GraduationCap,
  Menu,
  X,
} from "lucide-react";

import { useCollection } from "./HomeUI";

const navigation = [
  { title: "Home", href: "/" },
  { title: "About Us", href: "/aboutus" },
  { title: "Courses", href: "/#courses" },
  {
    title: "Certification",
    href: "/certificate-demo",
  },
  {
    title: "Verification",
    href: "/verify/verification",
  },
  { title: "Contact", href: "/contact" },
];

const loginOptions = [
  {
    title: "Institute Login",
    href: "/login/institute",
    icon: Building2,
  },
  {
    title: "Student Login",
    href: "/student/login",
    icon: GraduationCap,
  },
];

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);

  const headerRef = useRef(null);

  const { data } = useCollection("website", "", 1);

  const website = data[0];

  useEffect(() => {
    function handleScroll() {
      setScrolled(window.scrollY > 40);
    }

    function handleOutside(event) {
      if (!headerRef.current?.contains(event.target)) {
        setLoginOpen(false);
        setMenuOpen(false);
      }
    }

    function handleEscape(event) {
      if (event.key === "Escape") {
        setMenuOpen(false);
        setLoginOpen(false);
      }
    }

    handleScroll();

    window.addEventListener("scroll", handleScroll, {
      passive: true,
    });

    document.addEventListener(
      "pointerdown",
      handleOutside
    );

    document.addEventListener(
      "keydown",
      handleEscape
    );

    return () => {
      window.removeEventListener(
        "scroll",
        handleScroll
      );

      document.removeEventListener(
        "pointerdown",
        handleOutside
      );

      document.removeEventListener(
        "keydown",
        handleEscape
      );
    };
  }, []);

  function closeMenus() {
    setMenuOpen(false);
    setLoginOpen(false);
  }

  return (
    <motion.header
      ref={headerRef}
      initial={{ y: -100, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{
        duration: 0.7,
        ease: [0.22, 1, 0.36, 1],
      }}
      className={`fixed inset-x-0 top-0 z-[100] px-3 transition-all duration-500 md:px-6 ${
        scrolled ? "py-2" : "py-4"
      }`}
    >
      <div
        className={`relative mx-auto max-w-[1500px] rounded-[24px] border transition-all duration-500 ${
          scrolled || menuOpen
            ? "border-white/10 bg-[#080d20]/95 shadow-2xl backdrop-blur-2xl"
            : "border-white/10 bg-white/[0.06] backdrop-blur-xl"
        }`}
      >
        <div className="flex h-[72px] items-center justify-between gap-5 px-5 lg:px-7">

          {/* LOGO */}

          <Link
            href="/"
            onClick={closeMenus}
            className="flex shrink-0 items-center gap-3"
          >
            {website?.logoUrl ? (
              <img
                src={website.logoUrl}
                alt={website.siteName || "BNMI India"}
                className="h-11 max-w-[175px] object-contain md:h-12"
              />
            ) : (
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-pink-500 text-white">
                  <GraduationCap size={25} />
                </div>

                <span className="text-xl font-black tracking-tight text-white">
                  {website?.siteName || "BNMI"}
                </span>
              </div>
            )}
          </Link>

          {/* DESKTOP NAVIGATION */}

          <nav
            aria-label="Main navigation"
            className="hidden items-center gap-6 xl:flex"
          >
            {navigation.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={closeMenus}
                className="group relative py-3 text-sm font-medium text-slate-200 transition-colors hover:text-white"
              >
                {item.title}

                <span className="absolute bottom-1 left-0 h-[2px] w-0 rounded-full bg-gradient-to-r from-violet-400 to-pink-400 transition-all duration-300 group-hover:w-full" />
              </Link>
            ))}
          </nav>

          {/* DESKTOP ACTIONS */}

          <div className="hidden items-center gap-3 xl:flex">

            <div className="relative">
              <button
                type="button"
                aria-expanded={loginOpen}
                onClick={() => setLoginOpen(!loginOpen)}
                className="flex cursor-pointer items-center gap-2 rounded-full border border-white/20 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/10"
              >
                Login

                <ChevronDown
                  size={16}
                  className={`transition-transform ${
                    loginOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              <AnimatePresence>
                {loginOpen && (
                  <motion.div
                    initial={{
                      opacity: 0,
                      y: 12,
                      scale: 0.96,
                    }}
                    animate={{
                      opacity: 1,
                      y: 0,
                      scale: 1,
                    }}
                    exit={{
                      opacity: 0,
                      y: 10,
                      scale: 0.96,
                    }}
                    className="absolute right-0 top-full mt-4 w-60 rounded-3xl border border-slate-100 bg-white p-2 shadow-2xl"
                  >
                    {loginOptions.map((item) => {
                      const Icon = item.icon;

                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          onClick={closeMenus}
                          className="flex items-center gap-3 rounded-2xl p-3 text-sm font-semibold text-slate-800 transition hover:bg-violet-50 hover:text-violet-700"
                        >
                          <span className="rounded-xl bg-violet-100 p-2 text-violet-600">
                            <Icon size={19} />
                          </span>

                          {item.title}
                        </Link>
                      );
                    })}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <Link
              href="/franchise/signup"
              className="group flex items-center gap-2 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-500 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-violet-500/20 transition duration-300 hover:-translate-y-1 hover:shadow-violet-500/40"
            >
              Get Franchise

              <ArrowUpRight
                size={17}
                className="transition-transform group-hover:rotate-12"
              />
            </Link>
          </div>

          {/* MOBILE BUTTON */}

          <button
            type="button"
            aria-label="Toggle navigation"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(!menuOpen)}
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-2xl bg-white/10 text-white xl:hidden"
          >
            {menuOpen ? (
              <X size={24} />
            ) : (
              <Menu size={24} />
            )}
          </button>
        </div>

        {/* MOBILE MENU */}

        <AnimatePresence>
          {menuOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{
                height: "auto",
                opacity: 1,
              }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.3 }}
              className="overflow-hidden xl:hidden"
            >
              <div className="max-h-[75dvh] overflow-y-auto border-t border-white/10 p-5">
                {navigation.map((item, index) => (
                  <motion.div
                    key={item.href}
                    initial={{
                      opacity: 0,
                      x: -20,
                    }}
                    animate={{
                      opacity: 1,
                      x: 0,
                    }}
                    transition={{
                      delay: index * 0.05,
                    }}
                  >
                    <Link
                      href={item.href}
                      onClick={closeMenus}
                      className="flex items-center justify-between border-b border-white/10 py-4 text-base font-medium text-white"
                    >
                      {item.title}
                      <ArrowUpRight
                        size={17}
                        className="text-violet-400"
                      />
                    </Link>
                  </motion.div>
                ))}

                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  {loginOptions.map((item) => {
                    const Icon = item.icon;

                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={closeMenus}
                        className="flex items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/5 px-4 py-3 text-sm font-semibold text-white"
                      >
                        <Icon size={19} />
                        {item.title}
                      </Link>
                    );
                  })}
                </div>

                <Link
                  href="/franchise/signup"
                  onClick={closeMenus}
                  className="mt-3 flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-violet-600 to-pink-500 py-4 font-bold text-white"
                >
                  Get Franchise
                  <ArrowUpRight size={19} />
                </Link>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.header>
  );
}