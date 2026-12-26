"use client";

import { useEffect, useRef, useState } from "react";
import { Menu, X } from "lucide-react";
import { BrandLogo, Button, Container } from "@/components/brand";
import { NAV_LINKS } from "@/lib/marketingContent";

export default function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const menuButtonRef = useRef(null);
  const drawerRef = useRef(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) {
      document.body.style.overflow = "";
      return undefined;
    }

    document.body.style.overflow = "hidden";
    const drawer = drawerRef.current;
    const focusables = drawer
      ? Array.from(
          drawer.querySelectorAll(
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
        setMobileMenuOpen(false);
        menuButtonRef.current?.focus();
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

    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileMenuOpen]);

  return (
    <header
      className={`sticky top-0 left-0 right-0 z-50 bg-[#0A0A0A]/95 backdrop-blur-md transition-[border-color] duration-150 ${
        scrolled ? "border-b border-[#262626]" : "border-b border-transparent"
      }`}
    >
      <Container className="h-16 sm:h-[72px] flex items-center justify-between gap-4">
        <BrandLogo href="/" surface="dark" />

        {/* Desktop nav */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-6"
        >
          {NAV_LINKS.map((item) =>
            item.external ? (
              <a
                key={item.label}
                href={item.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center min-h-[44px] brand-type-13 text-[#A1A1AA] hover:text-white transition-colors rounded-[6px] px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
              >
                {item.label}
              </a>
            ) : (
              <a
                key={item.label}
                href={item.href}
                className="inline-flex items-center min-h-[44px] brand-type-13 text-[#A1A1AA] hover:text-white transition-colors rounded-[6px] px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
              >
                {item.label}
              </a>
            )
          )}
        </nav>

        {/* Desktop actions */}
        <div className="hidden md:flex items-center gap-3">
          <Button variant="ghost" surface="dark" href="/login">
            Sign in
          </Button>
          <Button variant="primary" surface="dark" href="/app">
            Get started
          </Button>
        </div>

        {/* Mobile menu button */}
        <button
          ref={menuButtonRef}
          type="button"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
          aria-expanded={mobileMenuOpen}
          aria-controls="mobile-nav-drawer"
          className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-[10px] border border-[#262626] text-white hover:bg-[#141414] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
        >
          {mobileMenuOpen ? (
            <X size={20} aria-hidden="true" />
          ) : (
            <Menu size={20} aria-hidden="true" />
          )}
        </button>
      </Container>

      {/* Mobile Drawer with focus trap + Esc */}
      {mobileMenuOpen && (
        <div
          id="mobile-nav-drawer"
          ref={drawerRef}
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
          className="md:hidden fixed inset-x-0 top-16 bg-[#0A0A0A] border-b border-[#262626] px-4 py-6 space-y-4 z-50"
        >
          <nav aria-label="Mobile links" className="flex flex-col gap-1">
            {NAV_LINKS.map((item) =>
              item.external ? (
                <a
                  key={item.label}
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setMobileMenuOpen(false)}
                  className="min-h-[44px] flex items-center px-3 rounded-[6px] text-[15px] text-[#E5E5E5] hover:bg-[#141414] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
                >
                  {item.label}
                </a>
              ) : (
                <a
                  key={item.label}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="min-h-[44px] flex items-center px-3 rounded-[6px] text-[15px] text-[#E5E5E5] hover:bg-[#141414] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]"
                >
                  {item.label}
                </a>
              )
            )}
          </nav>

          <div className="pt-4 border-t border-[#262626] flex flex-col gap-3">
            <Button
              variant="ghost"
              surface="dark"
              href="/login"
              fullWidth
              onClick={() => setMobileMenuOpen(false)}
            >
              Sign in
            </Button>
            <Button
              variant="primary"
              surface="dark"
              href="/app"
              fullWidth
              onClick={() => setMobileMenuOpen(false)}
            >
              Get started
            </Button>
          </div>
        </div>
      )}
    </header>
  );
}
