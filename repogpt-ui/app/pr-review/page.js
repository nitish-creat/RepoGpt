"use client";

import { useState } from "react";
import Sidebar from "@/components/Sidebar";
import TopNav from "@/components/TopNav";
import PreviewBadge from "@/components/PreviewBadge";
import { GitMerge, FileText, AlertTriangle, Info, Lightbulb, Brain, Copy, CheckCircle2 } from "lucide-react";

function DiffLine({ oldNum, newNum, content, type = "context" }) {
  const bg =
    type === "del"
      ? "bg-error-container/20 text-error"
      : type === "add"
      ? "bg-secondary/10 text-secondary relative"
      : "text-on-surface-variant hover:bg-surface-container-low/50";
  return (
    <div className={`flex ${bg}`}>
      {type === "add" && <div className="absolute left-0 top-0 w-1 h-full bg-primary z-10" />}
      <div className="w-12 text-right pr-2 select-none opacity-50 border-r border-white/5 flex-shrink-0">
        {oldNum}
      </div>
      <div className="w-12 text-right pr-2 select-none opacity-50 border-r border-white/5 flex-shrink-0">
        {newNum}
      </div>
      <div className="pl-4 whitespace-pre">
        {type === "del" && <span className="select-none mr-2">-</span>}
        {type === "add" && <span className="select-none mr-2">+</span>}
        {content}
      </div>
    </div>
  );
}

// Tailwind can't see interpolated class names like `border-${color}/30`,
// so each severity gets a fully static class set instead of a computed one.
const SEVERITY_STYLES = {
  CRITICAL: {
    card: "border-error/30",
    dot: "bg-error",
    badge: "text-error bg-error-container/30 border-error/20",
  },
  WARNING: {
    card: "border-primary/30",
    dot: "bg-primary",
    badge: "text-primary bg-primary-container/20 border-primary/20",
  },
  SUGGESTION: {
    card: "border-secondary/30",
    dot: "bg-secondary",
    badge: "text-secondary bg-secondary-container/10 border-secondary/20",
  },
};

const INSIGHTS = [
  {
    id: "critical-1",
    severity: "CRITICAL",
    icon: AlertTriangle,
    line: "Line 26",
    title: "Missing Edge Runtime Imports",
    body: "The `Request`, `Env`, and `ExecutionContext` types are used but not imported from `@cloudflare/workers-types`. This will cause a build failure in the Edge environment.",
    suggestion: `import { verifyToken } from '../utils/jwt';
import { User } from '../models/user';
+ import type { Env } from '../types/env';`,
    action: "Apply Fix",
  },
  {
    id: "warning-1",
    severity: "WARNING",
    icon: Info,
    line: "Line 28",
    title: "Loose Header Check",
    body: "While functional, using `.startsWith('Bearer ')` is case-sensitive. Consider ensuring the header parsing is robust against variations in client implementations.",
  },
  {
    id: "suggestion-1",
    severity: "SUGGESTION",
    icon: Lightbulb,
    line: "Line 32",
    title: "JWT Verification Strategy",
    body: "Consider caching the JWKS response to avoid a network round-trip on every request at the edge.",
  },
];

export default function PrReviewPage() {
  const [resolvedIds, setResolvedIds] = useState([]);
  const activeInsights = INSIGHTS.filter((i) => !resolvedIds.includes(i.id));
  const allSafeResolved = resolvedIds.length === INSIGHTS.length;

  function resolveInsight(id) {
    setResolvedIds((prev) => [...prev, id]);
  }

  function applyAllSafe() {
    setResolvedIds(INSIGHTS.map((i) => i.id));
  }

  return (
    <div className="bg-background text-on-background overflow-hidden h-screen">
      <Sidebar activeHref="/pr-review" />
      <TopNav active="Repositories" searchPlaceholder="Search RepoGPT..." />

      <main className="ml-[240px] pt-16 h-screen flex flex-col">
        {/* PR header */}
        <div className="px-lg py-md border-b border-white/5 flex flex-col gap-xs shrink-0 bg-surface-container-lowest">
          <div className="flex items-start justify-between">
            <div>
              <div className="flex items-center gap-sm mb-xs">
                <GitMerge size={20} className="text-secondary" />
                <h2 className="text-xl font-semibold">Refactor auth middleware for edge compatibility</h2>
                <span className="font-mono text-sm text-on-surface-variant">#492</span>
                <PreviewBadge />
              </div>
              <div className="flex items-center gap-sm font-mono text-xs">
                <span className="px-2 py-1 rounded-sm bg-surface-container text-on-surface-variant border border-outline-variant">
                  feature/edge-auth
                </span>
                <span className="text-outline">→</span>
                <span className="px-2 py-1 rounded-sm bg-surface-container border border-outline-variant">main</span>
              </div>
            </div>
            <span className="flex items-center gap-xs px-3 py-1.5 rounded-full bg-secondary-container/10 border border-secondary/20 text-secondary font-mono text-xs">
              <span className="w-1.5 h-1.5 rounded-full bg-secondary" />
              AI Reviewing
            </span>
          </div>
        </div>

        {/* Split workspace */}
        <div className="flex-1 flex overflow-hidden">
          {/* Diff view */}
          <div className="flex-[3] flex flex-col bg-surface border-r border-white/5 overflow-hidden">
            <div className="px-md py-sm bg-surface-container-low border-b border-white/5 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-xs font-mono text-sm">
                <FileText size={16} className="text-outline" />
                src/middleware/auth.ts
              </div>
              <div className="font-mono text-xs space-x-2">
                <span className="text-error">- 12</span>
                <span className="text-secondary">+ 45</span>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto font-mono text-sm leading-relaxed bg-[#0A0E1A]">
              <DiffLine oldNum={24} newNum={24} content="import { verifyToken } from '../utils/jwt';" />
              <DiffLine oldNum={25} newNum={25} content="import { User } from '../models/user';" />
              <DiffLine oldNum={26} newNum="" type="del" content="export const authMiddleware = async (req, res, next) => {" />
              <DiffLine oldNum={27} newNum="" type="del" content="  const token = req.headers.authorization?.split(' ')[1];" />
              <DiffLine oldNum={28} newNum="" type="del" content="  if (!token) return res.status(401).send('Unauthorized');" />
              <DiffLine oldNum="" newNum={26} type="add" content="export const authMiddleware = async (request: Request, env: Env, ctx: ExecutionContext) => {" />
              <DiffLine oldNum="" newNum={27} type="add" content="  const authHeader = request.headers.get('Authorization');" />
              <DiffLine oldNum="" newNum={28} type="add" content="  if (!authHeader || !authHeader.startsWith('Bearer ')) {" />
              <DiffLine oldNum="" newNum={29} type="add" content="    return new Response('Unauthorized', { status: 401 });" />
              <DiffLine oldNum="" newNum={30} type="add" content="  }" />
              <DiffLine oldNum={29} newNum={31} content=" " />
              <DiffLine oldNum={30} newNum={32} content="  try {" />
            </div>
          </div>

          {/* AI Insights */}
          <div className="flex-[2] flex flex-col bg-surface-container-lowest relative z-10 min-w-[320px]">
            <div className="px-md py-sm border-b border-white/5 flex items-center justify-between shrink-0 bg-surface-container-lowest/80 backdrop-blur-md">
              <div className="flex items-center gap-sm">
                <Brain size={20} className="text-primary" />
                <h3 className="text-base font-semibold">AI Insights</h3>
              </div>
              <span className="font-mono text-xs text-outline bg-surface-container px-2 py-1 rounded">
                {activeInsights.length} Issues Found
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-md space-y-md pb-24">
              {activeInsights.length === 0 && (
                <div className="flex flex-col items-center justify-center text-center gap-sm py-xl text-on-surface-variant">
                  <CheckCircle2 size={32} className="text-secondary" />
                  <p className="text-sm">All issues resolved. Nice work.</p>
                </div>
              )}
              {activeInsights.map((insight) => {
                const styles = SEVERITY_STYLES[insight.severity];
                return (
                <div
                  key={insight.title}
                  className={`relative bg-surface/60 backdrop-blur-md border rounded-xl p-sm transition-all ${styles.card}`}
                >
                  <div
                    className={`absolute -left-[20px] top-4 w-3 h-3 rounded-full border-[3px] border-surface-container-lowest ${styles.dot}`}
                  />
                  <div className="flex items-center justify-between mb-2">
                    <span
                      className={`flex items-center gap-xs font-mono text-xs px-2 py-1 rounded border ${styles.badge}`}
                    >
                      <insight.icon size={14} />
                      {insight.severity}
                    </span>
                    <span className="font-mono text-xs text-outline">{insight.line}</span>
                  </div>
                  <h4 className="font-semibold mb-1">{insight.title}</h4>
                  <p className="text-sm text-on-surface-variant">{insight.body}</p>

                  {insight.suggestion ? (
                    <>
                      <div className="mt-sm bg-surface-container-highest rounded-lg border border-white/5 p-sm relative">
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-mono text-[10px] text-on-surface-variant">Suggested Change</span>
                          <button onClick={() => navigator.clipboard?.writeText(insight.suggestion)} title="Copy suggestion">
                            <Copy size={14} className="cursor-pointer hover:text-primary" />
                          </button>
                        </div>
                        <pre className="font-mono text-xs text-on-surface-variant whitespace-pre-wrap">
                          {insight.suggestion}
                        </pre>
                      </div>
                      <div className="flex justify-end gap-sm mt-sm">
                        <button
                          onClick={() => resolveInsight(insight.id)}
                          className="font-mono text-xs text-on-surface-variant hover:text-on-surface"
                        >
                          Dismiss
                        </button>
                        <button
                          onClick={() => resolveInsight(insight.id)}
                          className="font-mono text-xs bg-primary-container text-on-primary-container px-sm py-1.5 rounded-lg hover:brightness-110 transition-all"
                        >
                          {insight.action}
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="flex justify-end mt-sm">
                      <button
                        onClick={() => resolveInsight(insight.id)}
                        className="font-mono text-xs text-on-surface-variant hover:text-on-surface"
                      >
                        Acknowledge
                      </button>
                    </div>
                  )}
                </div>
                );
              })}
            </div>

            <div className="absolute bottom-0 left-0 right-0 p-sm bg-gradient-to-t from-surface-container-lowest via-surface-container-lowest to-transparent">
              <button
                onClick={applyAllSafe}
                disabled={allSafeResolved}
                className="w-full bg-gradient-to-r from-primary-container to-inverse-primary text-white font-mono text-xs py-sm rounded-lg hover:brightness-110 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {allSafeResolved ? "All suggestions applied" : "Apply All Safe AI Suggestions"}
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
