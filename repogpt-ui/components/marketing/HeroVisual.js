"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import MascotFallback from "./MascotFallback";

const MascotCanvas = dynamic(() => import("./MascotCanvas"), {
  ssr: false,
  loading: () => <MascotFallback />,
});

export function getHeroVisualMode() {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return "static";
  }
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  return reduced || coarse ? "static" : "interactive";
}

export default function HeroVisual() {
  const [mode, setMode] = useState("static");
  const [webglFailed, setWebglFailed] = useState(false);
  const [pointerOffset, setPointerOffset] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const syncMode = () => setMode(getHeroVisualMode());
    const raf = requestAnimationFrame(syncMode);

    const motionQuery =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    motionQuery?.addEventListener?.("change", syncMode);

    return () => {
      cancelAnimationFrame(raf);
      motionQuery?.removeEventListener?.("change", syncMode);
    };
  }, []);

  useEffect(() => {
    if (mode !== "interactive") return undefined;

    const onPointerMove = (e) => {
      const nx = (e.clientX / window.innerWidth) * 2 - 1;
      const ny = (e.clientY / window.innerHeight) * 2 - 1;
      setPointerOffset({
        x: Math.max(-1, Math.min(1, nx)),
        y: Math.max(-1, Math.min(1, ny)),
      });
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    return () => window.removeEventListener("pointermove", onPointerMove);
  }, [mode]);

  const interactive = mode === "interactive" && !webglFailed;

  return (
    <div
      data-mascot-mode={interactive ? "interactive" : "static"}
      aria-hidden="true"
      className="relative w-full h-[380px] sm:h-[440px] flex items-center justify-center select-none"
    >
      {/* Single restrained blue glow strictly behind the mascot */}
      <div
        className="pointer-events-none absolute w-[260px] h-[260px] sm:w-[320px] sm:h-[320px] rounded-full"
        style={{
          background:
            "radial-gradient(circle, rgba(59,130,246,0.24) 0%, rgba(10,10,10,0) 68%)",
        }}
      />

      {/* Mascot (3D on desktop hover, static SVG on SSR/touch/reduced-motion) */}
      <div
        className={`relative z-20 w-[260px] h-[280px] sm:w-[300px] sm:h-[320px] ${
          interactive ? "brand-float-slow" : ""
        }`}
      >
        {interactive ? (
          <MascotCanvas onError={() => setWebglFailed(true)} />
        ) : (
          <MascotFallback />
        )}
      </div>

      {/* Floating Card (a): Cited repository answer (dimmer than mascot) */}
      <div
        className="hidden sm:block absolute left-0 top-8 z-10 w-[228px] rounded-[10px] border border-[#262626] bg-[#141414]/90 px-3.5 py-2.5 text-left opacity-80 transition-transform duration-200 motion-reduce:transition-none"
        style={
          interactive
            ? {
                transform: `translate3d(${pointerOffset.x * -10}px, ${
                  pointerOffset.y * -8
                }px, 0)`,
              }
            : undefined
        }
      >
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <span className="font-brand-mono text-[11px] px-1.5 py-0.5 rounded-[6px] bg-[#EFF4FF]/10 border border-[#3B82F6]/30 text-[#60A5FA]">
            app/main.py:42
          </span>
          <span className="font-brand-mono text-[10px] text-[#71717A]">Sample</span>
        </div>
        <p className="text-[12px] text-[#D4D4D8] leading-snug">
          CORS origins filtered from env before registering routers.
        </p>
      </div>

      {/* Floating Card (b): PDF citation (dimmer, different depth) */}
      <div
        className="hidden sm:block absolute right-0 top-14 z-10 w-[200px] rounded-[10px] border border-[#262626] bg-[#141414]/90 px-3.5 py-2.5 text-left opacity-75 transition-transform duration-200 motion-reduce:transition-none"
        style={
          interactive
            ? {
                transform: `translate3d(${pointerOffset.x * 14}px, ${
                  pointerOffset.y * -10
                }px, 0)`,
              }
            : undefined
        }
      >
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <span className="font-brand-mono text-[11px] px-1.5 py-0.5 rounded-[6px] bg-white/[0.06] border border-[#262626] text-[#93C5FD]">
            invoice.pdf &nbsp;p.2
          </span>
          <span className="font-brand-mono text-[10px] text-[#71717A]">Sample</span>
        </div>
        <p className="text-[12px] text-[#A1A1AA] leading-snug">
          Subtotal matched on page 2 line items.
        </p>
      </div>

      {/* Floating Card (c): Mini mind map preview */}
      <div
        className="hidden sm:block absolute right-6 bottom-6 z-10 w-[196px] rounded-[10px] border border-[#262626] bg-[#141414]/90 px-3.5 py-2.5 text-left opacity-75 transition-transform duration-200 motion-reduce:transition-none"
        style={
          interactive
            ? {
                transform: `translate3d(${pointerOffset.x * 8}px, ${
                  pointerOffset.y * 12
                }px, 0)`,
              }
            : undefined
        }
      >
        <div className="flex items-center justify-between mb-1.5">
          <span className="font-brand-mono text-[11px] text-[#A1A1AA]">
            Mind map
          </span>
          <span className="font-brand-mono text-[10px] text-[#71717A]">Sample</span>
        </div>
        <svg viewBox="0 0 160 44" className="w-full h-auto" fill="none">
          <path d="M36 22H72M72 22V9H104M72 22V35H104" stroke="#3F3F46" strokeWidth="1.5" />
          <rect x="2" y="13" width="38" height="18" rx="4" fill="#1E293B" stroke="#3B82F6" strokeWidth="1.2" />
          <rect x="104" y="2" width="52" height="14" rx="4" fill="#18181B" stroke="#3F3F46" />
          <rect x="104" y="27" width="52" height="14" rx="4" fill="#18181B" stroke="#3F3F46" />
        </svg>
      </div>
    </div>
  );
}
