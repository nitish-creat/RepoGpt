"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { BrandLogo, Button, Container } from "@/components/brand";
import { getMotionCapabilities } from "@/lib/gsapSetup";
import { NAV_LINKS } from "@/lib/marketingContent";
import MagneticCta from "./MagneticCta";

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const lastYRef = useRef(0);
  const menuRef = useRef(null);
  const toggleBtnRef = useRef(null);

  useEffect(() => {
    const { reduced } = getMotionCapabilities();
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 16);

      if (reduced || mobileOpen) {
        setHidden(false);
        lastYRef.current = y;
        return;
      }

      if (y > 120 && y > lastYRef.current + 6) {
        setHidden(true);
      } else if (y < lastYRef.current - 6 || y <= 80) {
        setHidden(false);
      }
      lastYRef.current = y;
    };

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [mobileOpen]);

  // Focus trap + Escape handling inside mobile menu
  useEffect(() => {
    if (!mobileOpen) return undefined;

    const panel = menuRef.current;
    const focusables = panel
      ? Array.from(
          panel.querySelectorAll(
            'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        )
      : [];

    if (focusables[0]) {
      focusables[0].focus();
    }

    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setMobileOpen(false);
        toggleBtnRef.current?.focus();
        return;
      }
      if (e.key === "Tab" && focusables.length > 0) {
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-50 transition-transform duration-300 ease-out motion-reduce:transition-none ${
        hidden && !mobileOpen ? "-translate-y-full" : "translate-y-0"
      } ${
        scrolled
          ? "bg-[#07080A]/92 backdrop-blur-md border-b border-white/[0.10]"
          : "bg-[#07080A]/75 border-b border-transparent"
      }`}
    >
      <Container>
        <nav
          aria-label="Primary navigation"
          className="h-16 flex items-center justify-between gap-4"
        >
          <BrandLogo href="/" />

          {/* Desktop links */}
          <div className="hidden md:flex items-center gap-7">
            {NAV_LINKS.map((item) =>
              item.external ? (
                <a
                  key={item.label}
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-cursor-label="GitHub"
                  className="inline-flex items-center min-h-[44px] px-1 text-[14px] text-[#A1A1AA] hover:text-white transition-colors rounded-[6px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]"
                >
                  {item.label}
                </a>
              ) : (
                <a
                  key={item.label}
                  href={item.href}
                  data-cursor-label="Inspect"
                  className="inline-flex items-center min-h-[44px] px-1 text-[14px] text-[#A1A1AA] hover:text-white transition-colors rounded-[6px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]"
                >
                  {item.label}
                </a>
              )
            )}
          </div>

          {/* Desktop CTAs */}
          <div className="hidden md:flex items-center gap-3">
            <Button variant="ghost" surface="dark" href="/login" cursorLabel="Sign in">
              Sign in
            </Button>
            <MagneticCta>
              <Button variant="primary" surface="dark" href="/app" cursorLabel="Open">
                Get started
              </Button>
            </MagneticCta>
          </div>

          {/* Mobile toggle button */}
          <button
            ref={toggleBtnRef}
            type="button"
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav-drawer"
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            onClick={() => setMobileOpen((v) => !v)}
            className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-[10px] border border-white/[0.14] text-white hover:bg-[#15181D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA] cursor-pointer"
          >
            {mobileOpen ? (
              <X size={20} aria-hidden="true" />
            ) : (
              <Menu size={20} aria-hidden="true" />
            )}
          </button>
        </nav>

        {/* Mobile menu panel */}
        {mobileOpen && (
          <div
            ref={menuRef}
            id="mobile-nav-drawer"
            role="dialog"
            aria-modal="false"
            aria-label="Mobile menu"
            className="md:hidden py-4 pb-6 border-t border-white/[0.10] bg-[#07080A] space-y-2"
          >
            {NAV_LINKS.map((item) =>
              item.external ? (
                <a
                  key={item.label}
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center min-h-[44px] px-3 rounded-[10px] text-[15px] text-[#F4F4F5] hover:bg-[#15181D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]"
                >
                  {item.label}
                </a>
              ) : (
                <a
                  key={item.label}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center min-h-[44px] px-3 rounded-[10px] text-[15px] text-[#F4F4F5] hover:bg-[#15181D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]"
                >
                  {item.label}
                </a>
              )
            )}

            <div className="pt-3 flex flex-col gap-2.5 border-t border-white/[0.10]">
              <Link
                href="/login"
                onClick={() => setMobileOpen(false)}
                className="flex items-center justify-center min-h-[44px] rounded-[10px] border border-white/[0.14] text-[15px] font-medium text-[#F4F4F5] hover:bg-[#15181D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]"
              >
                Sign in
              </Link>
              <Link
                href="/app"
                onClick={() => setMobileOpen(false)}
                className="flex items-center justify-center min-h-[44px] rounded-[10px] bg-white text-[#07080A] text-[15px] font-medium hover:bg-[#F4F4F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]"
              >
                Get started
              </Link>
            </div>
          </div>
        )}
      </Container>
    </header>
  );
}
