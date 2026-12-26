"use client";

import { useEffect, useRef, useState } from "react";
import { getMotionCapabilities } from "@/lib/gsapSetup";

export default function InspectCursor() {
  const dotRef = useRef(null);
  const ringRef = useRef(null);
  const [enabled, setEnabled] = useState(false);
  const [cursorState, setCursorState] = useState({
    visible: false,
    mode: "default", // "default" | "label" | "reticle" | "input"
    label: "",
  });

  useEffect(() => {
    const sync = () => {
      const { reduced, finePointer } = getMotionCapabilities();
      const shouldEnable = !reduced && finePointer;
      setEnabled(shouldEnable);
      const brandEl = document.querySelector(".brand");
      if (brandEl) {
        brandEl.classList.toggle("brand-cursor-active", shouldEnable);
      }
    };
    sync();

    const mReduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const mPointer = window.matchMedia("(pointer: fine)");
    mReduce.addEventListener?.("change", sync);
    mPointer.addEventListener?.("change", sync);

    return () => {
      mReduce.removeEventListener?.("change", sync);
      mPointer.removeEventListener?.("change", sync);
      document.querySelector(".brand")?.classList.remove("brand-cursor-active");
    };
  }, []);

  useEffect(() => {
    if (!enabled) return undefined;

    let mx = window.innerWidth * 0.5;
    let my = window.innerHeight * 0.5;
    let rx = mx;
    let ry = my;
    let rafId = null;
    let active = false;

    const tick = () => {
      if (document.hidden || !active) {
        rafId = null;
        return;
      }
      rx += (mx - rx) * 0.18;
      ry += (my - ry) * 0.18;

      if (dotRef.current) {
        dotRef.current.style.transform = `translate3d(${mx}px, ${my}px, 0)`;
      }
      if (ringRef.current) {
        ringRef.current.style.transform = `translate3d(${rx}px, ${ry}px, 0)`;
      }
      rafId = requestAnimationFrame(tick);
    };

    const ensureLoop = () => {
      if (!rafId && !document.hidden && active) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const onMove = (e) => {
      mx = e.clientX;
      my = e.clientY;
      active = true;

      const target = e.target;
      let nextMode = "default";
      let nextLabel = "";

      if (target?.closest?.("input, textarea, select, [contenteditable='true']")) {
        nextMode = "input";
      } else {
        const labeled = target?.closest?.("[data-cursor-label]");
        const reticle = target?.closest?.("[data-cursor='reticle']");
        const interactive = target?.closest?.("a, button, [role='button']");

        if (reticle) {
          nextMode = "reticle";
        } else if (labeled) {
          nextMode = "label";
          nextLabel = labeled.getAttribute("data-cursor-label") || "Inspect";
        } else if (interactive) {
          nextMode = "label";
          nextLabel = interactive.tagName === "A" ? "Open" : "Inspect";
        }
      }

      setCursorState((prev) =>
        prev.visible && prev.mode === nextMode && prev.label === nextLabel
          ? prev
          : { visible: true, mode: nextMode, label: nextLabel }
      );
      ensureLoop();
    };

    const onLeave = () => {
      active = false;
      setCursorState((prev) => ({ ...prev, visible: false }));
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const onVis = () => {
      if (document.hidden && rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      } else if (!document.hidden && active) {
        ensureLoop();
      }
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("mouseleave", onLeave);
    document.addEventListener("visibilitychange", onVis);

    return () => {
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("mouseleave", onLeave);
      document.removeEventListener("visibilitychange", onVis);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [enabled]);

  if (!enabled) return null;

  const isHidden = !cursorState.visible || cursorState.mode === "input";
  const isReticle = cursorState.mode === "reticle";
  const isLabel = cursorState.mode === "label";

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[90] overflow-hidden"
      style={{ opacity: isHidden ? 0 : 1, transition: "opacity 150ms ease" }}
    >
      {/* Inner crisp dot */}
      <div
        ref={dotRef}
        className="fixed top-0 left-0 -ml-[3px] -mt-[3px] w-[6px] h-[6px] rounded-full will-change-transform"
        style={{
          backgroundColor: isReticle ? "#60A5FA" : "#FFFFFF",
        }}
      />

      {/* Following ring / label / blue reticle */}
      <div
        ref={ringRef}
        className="fixed top-0 left-0 flex items-center justify-center will-change-transform transition-[width,height,margin,border-color,background-color,border-radius] duration-200 ease-out"
        style={
          isReticle
            ? {
                width: 44,
                height: 44,
                marginLeft: -22,
                marginTop: -22,
                borderRadius: 6,
                border: "1.5px solid #60A5FA",
                backgroundColor: "rgba(37, 99, 235, 0.14)",
              }
            : isLabel
            ? {
                width: 72,
                height: 30,
                marginLeft: -36,
                marginTop: -15,
                borderRadius: 999,
                border: "1px solid rgba(255, 255, 255, 0.28)",
                backgroundColor: "rgba(14, 16, 19, 0.9)",
              }
            : {
                width: 28,
                height: 28,
                marginLeft: -14,
                marginTop: -14,
                borderRadius: 999,
                border: "1px solid rgba(255, 255, 255, 0.26)",
                backgroundColor: "transparent",
              }
        }
      >
        {isLabel && cursorState.label && (
          <span className="font-brand-mono text-[10px] uppercase tracking-[0.08em] text-white">
            {cursorState.label}
          </span>
        )}
        {isReticle && (
          <span className="block w-full h-[1px] bg-[#60A5FA]/40" />
        )}
      </div>
    </div>
  );
}
