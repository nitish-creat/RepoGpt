"use client";

import { useEffect, useRef } from "react";
import { getMotionCapabilities } from "@/lib/gsapSetup";

export default function MagneticCta({ children, strength = 0.22, className = "" }) {
  const wrapRef = useRef(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return undefined;

    const { reduced, finePointer } = getMotionCapabilities();
    if (reduced || !finePointer) return undefined;

    const onMove = (e) => {
      const rect = el.getBoundingClientRect();
      const dx = (e.clientX - (rect.left + rect.width / 2)) * strength;
      const dy = (e.clientY - (rect.top + rect.height / 2)) * strength;
      const clampedX = Math.max(-6, Math.min(6, dx));
      const clampedY = Math.max(-6, Math.min(6, dy));
      el.style.transform = `translate3d(${clampedX}px, ${clampedY}px, 0)`;
    };

    const onLeave = () => {
      el.style.transform = "translate3d(0px, 0px, 0px)";
    };

    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);
    return () => {
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
    };
  }, [strength]);

  return (
    <span
      ref={wrapRef}
      className={`inline-block transition-transform duration-200 ease-out motion-reduce:transition-none will-change-transform ${className}`.trim()}
    >
      {children}
    </span>
  );
}
