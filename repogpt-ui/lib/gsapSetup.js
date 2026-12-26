"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

let registered = false;

export function getMotionCapabilities() {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return { reduced: true, finePointer: false, mobileWidth: false };
  }
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(pointer: fine)").matches;
  const mobileWidth = window.innerWidth < 1024;
  return { reduced, finePointer, mobileWidth };
}

export function registerGsap() {
  if (typeof window === "undefined") return { gsap, ScrollTrigger };
  if (!registered) {
    gsap.registerPlugin(ScrollTrigger);
    registered = true;
  }
  return { gsap, ScrollTrigger };
}

export function splitMaskedLines(textLines) {
  return textLines.map((line, idx) => ({
    key: `line-${idx}`,
    text: line,
  }));
}
