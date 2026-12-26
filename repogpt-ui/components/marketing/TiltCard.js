"use client";

import { useEffect, useState } from "react";

export default function TiltCard({
  children,
  sampleLabel = "Sample",
  className = "",
}) {
  const [allowTilt, setAllowTilt] = useState(false);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50, hovered: false });

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return undefined;
    }
    const sync = () => {
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const coarse = window.matchMedia("(pointer: coarse)").matches;
      setAllowTilt(!reduced && !coarse);
    };
    const raf = requestAnimationFrame(sync);
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    mq?.addEventListener?.("change", sync);
    return () => {
      cancelAnimationFrame(raf);
      mq?.removeEventListener?.("change", sync);
    };
  }, []);

  const handleMouseMove = (e) => {
    if (!allowTilt) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / Math.max(1, rect.width);
    const py = (e.clientY - rect.top) / Math.max(1, rect.height);
    setTilt({
      rx: (0.5 - py) * 4,
      ry: (px - 0.5) * 4,
      gx: Math.round(px * 100),
      gy: Math.round(py * 100),
      hovered: true,
    });
  };

  const resetTilt = () => {
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 50, hovered: false });
  };

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseLeave={resetTilt}
      className={`relative bg-white border border-[#E5E2DC] rounded-[16px] p-5 sm:p-6 shadow-[0_2px_8px_rgba(10,10,10,0.06)] transition-transform duration-200 motion-reduce:transition-none overflow-hidden ${className}`.trim()}
      style={
        allowTilt && tilt.hovered
          ? {
              transform: `perspective(960px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
            }
          : undefined
      }
    >
      {/* Subtle hover glare only on non-touch motion-enabled desktops */}
      {allowTilt && tilt.hovered && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-60 transition-opacity duration-200"
          style={{
            background: `radial-gradient(280px circle at ${tilt.gx}% ${tilt.gy}%, rgba(37,99,235,0.06), transparent 70%)`,
          }}
        />
      )}

      <div className="relative z-10">{children}</div>

      <div className="relative z-10 mt-4 pt-3 border-t border-[#F0EDE6] flex items-center justify-end">
        <span className="font-brand-mono text-[11px] text-[#6B6B6B]">
          {sampleLabel}
        </span>
      </div>
    </div>
  );
}
