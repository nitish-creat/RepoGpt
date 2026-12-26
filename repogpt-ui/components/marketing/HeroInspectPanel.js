"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, FileCode2, FolderGit2 } from "lucide-react";
import { getMotionCapabilities, registerGsap } from "@/lib/gsapSetup";
import { HERO_PANEL_DATA } from "@/lib/heroPanelData";

const CYCLE_MS = 12000;
const FULL_QUESTION_WORDS = HERO_PANEL_DATA.question.split(" ");
const FULL_ANSWER_TEXT = `${HERO_PANEL_DATA.answerLead}${HERO_PANEL_DATA.answerCodeInline}${HERO_PANEL_DATA.answerTail}`;
const FULL_ANSWER_WORDS = FULL_ANSWER_TEXT.split(" ");

export function getHeroPanelStaticMode() {
  const { reduced, finePointer } = getMotionCapabilities();
  const narrow = typeof window !== "undefined" && window.innerWidth < 768;
  return reduced || !finePointer || narrow;
}

export default function HeroInspectPanel({ scrollExitRef = null }) {
  const wrapperRef = useRef(null);
  const windowRef = useRef(null);
  const satelliteRef = useRef(null);
  const hoveringRef = useRef(false);
  const visibleRef = useRef(true);
  const [staticMode, setStaticMode] = useState(true);
  const [elapsedMs, setElapsedMs] = useState(CYCLE_MS - 1500);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, px: 0, py: 0, specX: 50, specY: 20 });

  useEffect(() => {
    const check = () => {
      const shouldStatic = getHeroPanelStaticMode();
      setStaticMode(shouldStatic);
      if (shouldStatic) {
        setElapsedMs(CYCLE_MS - 1500);
      }
    };
    const rafInit = requestAnimationFrame(check);

    const mReduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const mPointer = window.matchMedia("(pointer: fine)");
    mReduce.addEventListener?.("change", check);
    mPointer.addEventListener?.("change", check);
    window.addEventListener("resize", check, { passive: true });

    const io =
      typeof IntersectionObserver !== "undefined" && wrapperRef.current
        ? new IntersectionObserver(
            ([entry]) => {
              visibleRef.current = Boolean(entry?.isIntersecting);
            },
            { threshold: 0.1 }
          )
        : null;
    if (io && wrapperRef.current) io.observe(wrapperRef.current);

    return () => {
      cancelAnimationFrame(rafInit);
      mReduce.removeEventListener?.("change", check);
      mPointer.removeEventListener?.("change", check);
      window.removeEventListener("resize", check);
      io?.disconnect();
    };
  }, []);

  // Optional gentle ScrollTrigger exit scale for scroll continuity into #story
  useEffect(() => {
    if (staticMode || !scrollExitRef?.current || !wrapperRef.current) {
      return undefined;
    }
    const { gsap } = registerGsap();
    const ctx = gsap.context(() => {
      gsap.to(wrapperRef.current, {
        scale: 0.96,
        y: -18,
        ease: "none",
        scrollTrigger: {
          trigger: scrollExitRef.current,
          start: "top top",
          end: "bottom top",
          scrub: 0.5,
        },
      });
    }, wrapperRef);
    return () => ctx.revert();
  }, [staticMode, scrollExitRef]);

  // 12-second ambient auto-play loop (pauses on hover, hidden tab, or off-screen)
  useEffect(() => {
    if (staticMode) return undefined;

    let rafId = null;
    let lastTs = performance.now();
    let acc = 0;

    const step = (now) => {
      const dt = Math.min(80, Math.max(0, now - lastTs));
      lastTs = now;

      if (!document.hidden && visibleRef.current && !hoveringRef.current) {
        acc = (acc + dt) % CYCLE_MS;
        // Throttle React updates cleanly (~20fps for crisp typing/phase transitions)
        setElapsedMs((prev) => (Math.abs(acc - prev) >= 48 || acc < prev ? acc : prev));
      }
      rafId = requestAnimationFrame(step);
    };

    const startRaf = requestAnimationFrame(() => {
      setElapsedMs(0);
      lastTs = performance.now();
      rafId = requestAnimationFrame(step);
    });

    return () => {
      cancelAnimationFrame(startRaf);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [staticMode]);

  const handlePointerMove = (e) => {
    if (staticMode || !windowRef.current) return;
    const rect = windowRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: Math.max(-4, Math.min(4, -ny * 7)),
      ry: Math.max(-4, Math.min(4, nx * 7)),
      px: Math.max(-8, Math.min(8, nx * 16)),
      py: Math.max(-6, Math.min(6, ny * 12)),
      specX: Math.round(((e.clientX - rect.left) / rect.width) * 100),
      specY: Math.round(((e.clientY - rect.top) / rect.height) * 100),
    });
  };

  const handlePointerEnter = () => {
    hoveringRef.current = true;
  };

  const handlePointerLeave = () => {
    hoveringRef.current = false;
    setTilt({ rx: 0, ry: 0, px: 0, py: 0, specX: 50, specY: 20 });
  };

  // Phase mapping over the 12s cycle:
  // 0..2400 typing question
  // 2400..5800 streaming answer
  // 5800..7200 highlight citation chip (single glow)
  // 7200..11100 verified drawer slides open + satellite card brightens
  // 11100..12000 smooth fade/reset
  const t = staticMode ? 9000 : elapsedMs;
  const phase =
    t < 2400
      ? "typing"
      : t < 5800
      ? "answering"
      : t < 7200
      ? "highlight"
      : t < 11100
      ? "verified"
      : "reset";

  const isReset = phase === "reset";
  const showAllFinal = staticMode || phase === "verified";
  const chipGlowing = !isReset && (phase === "highlight" || phase === "verified");
  const drawerVisible = !isReset && phase === "verified";

  const questionWordsVisible =
    staticMode || t >= 2400
      ? FULL_QUESTION_WORDS.length
      : Math.max(1, Math.ceil((t / 2400) * FULL_QUESTION_WORDS.length));

  const answerWordsVisible =
    staticMode || t >= 5800
      ? FULL_ANSWER_WORDS.length
      : t < 2400
      ? 0
      : Math.ceil(((t - 2400) / 3400) * FULL_ANSWER_WORDS.length);

  const citationVisible = staticMode || t >= 5400;

  return (
    <div
      ref={wrapperRef}
      data-testid="hero-inspect-panel"
      data-panel-phase={phase}
      className="relative w-full"
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      {/* Floating satellite card overlapping top-right corner with differential depth */}
      <div
        ref={satelliteRef}
        aria-hidden={phase === "typing" || isReset}
        className={`hidden sm:flex items-center gap-2.5 absolute -top-7 right-4 sm:-right-4 z-20 rounded-[10px] border px-3 py-2 transition-[opacity,border-color,background-color,transform] duration-500 ease-out will-change-transform pointer-events-none ${
          drawerVisible
            ? "opacity-100 border-[#60A5FA]/50 bg-[#15181D] shadow-[0_14px_34px_rgba(0,0,0,0.68)]"
            : "opacity-45 border-white/[0.08] bg-[#0E1013]/95"
        }`}
        style={
          !staticMode
            ? {
                transform: `translate3d(${tilt.px}px, ${tilt.py}px, 0)`,
              }
            : undefined
        }
      >
        <CheckCircle2
          size={14}
          aria-hidden="true"
          className={drawerVisible ? "text-[#22C55E]" : "text-[#71717A]"}
        />
        <div className="leading-tight">
          <p className="text-[11px] font-medium text-white">
            Citation verified
          </p>
          <p className="font-brand-mono text-[11px] text-[#60A5FA]">
            {HERO_PANEL_DATA.citationTag}
          </p>
        </div>
      </div>

      {/* Main 3D tilted product inspect panel */}
      <div
        ref={windowRef}
        data-cursor="reticle"
        className="relative rounded-[14px] border border-white/[0.10] bg-[#0E1013] shadow-[0_28px_72px_rgba(0,0,0,0.72)] overflow-hidden transition-transform duration-300 ease-out motion-reduce:transition-none will-change-transform"
        style={
          !staticMode
            ? {
                transform: `perspective(1200px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
              }
            : undefined
        }
      >
        {/* Subtle thin blue edge light along the TOP border only */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-0 right-0 h-[1px]"
          style={{
            background:
              "linear-gradient(90deg, rgba(255,255,255,0.04) 6%, rgba(96,165,250,0.7) 50%, rgba(255,255,255,0.04) 94%)",
          }}
        />

        {/* Soft specular sheen over panel surface on fine-pointer hover */}
        {!staticMode && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-60 transition-opacity duration-300"
            style={{
              background: `radial-gradient(280px circle at ${tilt.specX}% ${tilt.specY}%, rgba(255,255,255,0.04), transparent 70%)`,
            }}
          />
        )}

        {/* Window title bar (Sample grouped left so top-right floating card never overlaps it) */}
        <div className="relative z-10 px-4 py-3 border-b border-white/[0.10] bg-[#15181D]/75 flex items-center justify-start gap-2.5">
          <div className="inline-flex items-center gap-2 rounded-[6px] border border-white/[0.10] bg-[#0E1013] px-2.5 py-1 min-w-0">
            <span
              className="w-2 h-2 rounded-full bg-[#22C55E] shrink-0"
              aria-hidden="true"
            />
            <FolderGit2
              size={13}
              className="text-[#A1A1AA] shrink-0"
              aria-hidden="true"
            />
            <span className="font-brand-mono text-[12px] text-[#F4F4F5] truncate">
              {HERO_PANEL_DATA.repoName}
            </span>
          </div>

          <span className="font-brand-mono text-[11px] px-2 py-0.5 rounded-[4px] border border-white/[0.10] bg-[#0E1013] text-[#A1A1AA] shrink-0">
            Sample
          </span>
        </div>

        {/* Split workspace body: 55% chat left, 45% verified source viewer right on desktop */}
        <div
          className={`relative z-10 flex flex-col lg:flex-row transition-opacity duration-300 ${
            isReset ? "opacity-30" : "opacity-100"
          }`}
        >
          {/* Left pane (55% on desktop): Q&A + highlighted citation chip */}
          <div className="lg:w-[55%] p-4 sm:p-5 space-y-4 border-b lg:border-b-0 lg:border-r border-white/[0.10]">
            {/* User question bubble (full text accessible in aria-label; words stay in DOM) */}
            <div
              aria-label={HERO_PANEL_DATA.question}
              className="ml-auto max-w-[92%] rounded-[10px] border border-white/[0.10] bg-[#1C2027] px-3.5 py-2.5 text-[13px] leading-snug text-white"
            >
              {FULL_QUESTION_WORDS.map((word, idx) => (
                <span
                  key={`q-${idx}`}
                  aria-hidden="true"
                  className={`transition-opacity duration-150 ${
                    idx < questionWordsVisible ? "opacity-100" : "opacity-0"
                  }`}
                >
                  {word}
                  {idx < FULL_QUESTION_WORDS.length - 1 ? " " : ""}
                </span>
              ))}
              {phase === "typing" && (
                <span
                  aria-hidden="true"
                  className="inline-block w-[6px] h-[13px] ml-1 align-middle bg-[#60A5FA]"
                />
              )}
            </div>

            {/* Streamed assistant answer + citation chip */}
            <div className="rounded-[10px] border border-white/[0.10] bg-[#15181D] p-3.5 space-y-3">
              <p
                aria-label={FULL_ANSWER_TEXT}
                className="text-[13px] leading-relaxed text-[#F4F4F5]"
              >
                {FULL_ANSWER_WORDS.map((word, idx) => {
                  const shown = idx < answerWordsVisible;
                  const isSymbol = word === HERO_PANEL_DATA.answerCodeInline;
                  return (
                    <span
                      key={`a-${idx}`}
                      aria-hidden="true"
                      className={`transition-opacity duration-200 ${
                        shown ? "opacity-100" : "opacity-0"
                      } ${
                        isSymbol
                          ? "font-brand-mono text-[#F4F4F5] bg-[#1C2027] px-1 py-0.5 rounded-[4px]"
                          : ""
                      }`}
                    >
                      {word}
                      {idx < FULL_ANSWER_WORDS.length - 1 ? " " : ""}
                    </span>
                  );
                })}
              </p>

              {/* Single highlighted citation chip */}
              <div className="pt-0.5">
                <span
                  className={`inline-flex items-center gap-1.5 font-brand-mono text-[12px] px-2.5 py-1 rounded-[6px] border transition-all duration-300 ${
                    !citationVisible
                      ? "opacity-0 border-white/[0.10] bg-[#0E1013] text-[#A1A1AA]"
                      : chipGlowing
                      ? "opacity-100 border-[#60A5FA] bg-[rgba(37,99,235,0.18)] text-[#60A5FA] shadow-[0_0_24px_rgba(37,99,235,0.28)]"
                      : "opacity-100 border-white/[0.14] bg-[#0E1013] text-[#F4F4F5]"
                  }`}
                >
                  <FileCode2 size={12} aria-hidden="true" />
                  <span>{HERO_PANEL_DATA.citationTag}</span>
                </span>
              </div>
            </div>
          </div>

          {/* Right pane (45% on desktop, stacked compact snippet below lg): Source Viewer */}
          <div className="lg:w-[45%] bg-[#07080A]/65 p-3.5 sm:p-4 flex flex-col justify-between">
            <div>
              <div className="pb-2.5 mb-2.5 border-b border-white/[0.08] flex items-center justify-between gap-2">
                <span className="font-brand-mono text-[11px] text-[#A1A1AA] truncate">
                  {HERO_PANEL_DATA.source.displayPath}
                </span>
                <span
                  className={`inline-flex items-center gap-1 font-brand-mono text-[11px] transition-opacity duration-300 ${
                    drawerVisible ? "opacity-100 text-[#22C55E]" : "opacity-35 text-[#71717A]"
                  }`}
                >
                  <CheckCircle2 size={12} aria-hidden="true" />
                  verified
                </span>
              </div>

              {/* Exact repository lines kept mounted in DOM; transition smoothly on verify */}
              <div
                className={`font-brand-mono text-[11px] leading-[1.65] transition-all duration-500 ease-out ${
                  showAllFinal
                    ? "opacity-100 translate-y-0"
                    : "opacity-25 translate-y-1"
                }`}
              >
                {HERO_PANEL_DATA.source.lines.map((lineText, idx) => {
                  const lineNo = HERO_PANEL_DATA.source.startLine + idx;
                  const isCitedLine =
                    lineNo >= HERO_PANEL_DATA.source.highlightStartLine &&
                    lineNo <= HERO_PANEL_DATA.source.highlightEndLine;
                  const highlightActive = drawerVisible && isCitedLine;

                  return (
                    <div
                      key={lineNo}
                      className={`flex gap-2.5 px-2 rounded-[4px] border-l-2 transition-colors duration-300 ${
                        highlightActive
                          ? "border-[#60A5FA] bg-[rgba(37,99,235,0.14)] text-[#F4F4F5]"
                          : "border-transparent text-[#A1A1AA]"
                      }`}
                    >
                      <span
                        className={`w-5 shrink-0 text-right tabular-nums select-none ${
                          highlightActive ? "text-[#60A5FA]" : "text-[#71717A]"
                        }`}
                      >
                        {lineNo}
                      </span>
                      <span className="truncate whitespace-pre">
                        {lineText.trimStart() || " "}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
