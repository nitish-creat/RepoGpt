"use client";

import { useState } from "react";
import Link from "next/link";
import Sidebar from "@/components/Sidebar";
import PreviewBadge from "@/components/PreviewBadge";
import {
  MessageSquare,
  GitMerge as HubIcon,
  Search,
  Bell,
  Settings,
  ZoomIn,
  ZoomOut,
  Scan,
  X,
  Info,
  CheckCircle2,
  Terminal,
  Lock,
  Users,
  Database,
  Cpu,
} from "lucide-react";

const NODES = {
  gateway: {
    label: "API Gateway",
    tag: "Nginx / Kong",
    icon: HubIcon,
    iconWrap: "bg-primary-container/20 border-primary/30 text-primary",
    pos: "top-[150px] left-[300px]",
    desc: "Routes external traffic, applies rate limiting, and terminates TLS before forwarding to internal services.",
    runtime: "Nginx 1.25 / Kong 3.4",
    replicas: "2 / 2",
    logs: [
      { t: "[09:58:12]", level: "INFO", msg: "Config reloaded, 0 downtime" },
      { t: "[10:01:40]", level: "INFO", msg: "Rate limit threshold updated" },
      { t: "[10:12:03]", level: "WARN", msg: "Upstream latency > 300ms on /api/v1/users" },
    ],
  },
  auth: {
    label: "Auth Service",
    tag: "Node.js",
    icon: Lock,
    iconWrap: "bg-surface-container/50 border-white/20 text-on-surface",
    pos: "top-[400px] left-[200px]",
    desc: "Issues and verifies JWTs, manages refresh token rotation and session revocation.",
    runtime: "Node 20 (Alpine)",
    replicas: "3 / 3",
    logs: [
      { t: "[10:20:11]", level: "INFO", msg: "Token refresh handled" },
      { t: "[10:22:45]", level: "WARN", msg: "Expired refresh token rejected" },
      { t: "[10:30:02]", level: "INFO", msg: "Session revoked by user request" },
    ],
  },
  user: {
    label: "User Service",
    tag: "Go",
    icon: Users,
    iconWrap: "bg-primary/20 border-primary/50 text-primary",
    pos: "top-[400px] left-[400px]",
    desc: "Handles user profiles, authentication handoffs, and RBAC policies.",
    runtime: "Go 1.21 (Alpine)",
    replicas: "4 / 4",
    logs: [
      { t: "[10:42:01]", level: "INFO", msg: "Connection pool established" },
      { t: "[10:45:22]", level: "WARN", msg: "High latency detected on /api/v1/users" },
      { t: "[10:46:00]", level: "INFO", msg: "Scaling event triggered (CPU > 80%)" },
    ],
    pulse: true,
  },
  db: {
    label: "Primary DB",
    tag: "PostgreSQL",
    icon: Database,
    iconWrap: "bg-secondary-container/20 border-secondary/40 text-secondary",
    pos: "top-[650px] left-[400px]",
    desc: "Primary relational store for user, auth, and billing data. Read replicas handle analytics queries.",
    runtime: "PostgreSQL 15.3",
    replicas: "1 primary / 2 replicas",
    logs: [
      { t: "[10:10:00]", level: "INFO", msg: "Autovacuum completed on users table" },
      { t: "[10:25:18]", level: "INFO", msg: "Replica lag: 40ms" },
      { t: "[10:40:55]", level: "WARN", msg: "Slow query detected (820ms) on sessions" },
    ],
  },
  inference: {
    label: "Inference Engine",
    tag: "GPU Cluster",
    icon: Cpu,
    iconWrap: "bg-secondary/20 border-secondary/50 text-secondary",
    pos: "top-[300px] left-[650px]",
    desc: "Runs embedding generation and LLM inference for the RAG pipeline, backed by an autoscaling GPU pool.",
    runtime: "CUDA 12.2 / vLLM",
    replicas: "6 / 8 (scaling)",
    logs: [
      { t: "[10:15:30]", level: "INFO", msg: "Batch embedding job completed (2,048 chunks)" },
      { t: "[10:33:12]", level: "WARN", msg: "GPU load at 78%, autoscale triggered" },
      { t: "[10:41:09]", level: "INFO", msg: "New replica warmed up" },
    ],
  },
};

const LEVEL_COLOR = { INFO: "text-on-surface-variant", WARN: "text-primary", ERROR: "text-error" };

export default function ArchitecturePage() {
  const [selected, setSelected] = useState("user");
  const [panelOpen, setPanelOpen] = useState(true);
  const [zoom, setZoom] = useState(1);

  const node = NODES[selected];

  function resetView() {
    setZoom(1);
    setSelected("user");
  }

  return (
    <div className="bg-surface-container-lowest text-on-surface overflow-hidden h-screen w-full flex">
      <Sidebar activeHref="/architecture" />

      <div className="ml-[240px] flex-1 flex flex-col h-full relative">
        {/* Top bar */}
        <header className="fixed top-0 right-0 left-[240px] z-40 flex justify-between items-center px-md h-16 bg-surface/50 backdrop-blur-md border-b border-white/5">
          <nav className="flex gap-sm">
            <a href="#" className="font-mono text-xs px-sm py-xs text-on-surface-variant hover:text-secondary transition-all">
              Repositories
            </a>
            <a href="#" className="font-mono text-xs px-sm py-xs text-primary border-b-2 border-primary pb-1">
              Insights
            </a>
            <a href="#" className="font-mono text-xs px-sm py-xs text-on-surface-variant hover:text-secondary transition-all">
              Security
            </a>
          </nav>
          <div className="flex items-center gap-sm">
            <PreviewBadge />
            <div className="relative hidden lg:block">
              <Search size={18} className="absolute left-sm top-1/2 -translate-y-1/2 text-on-surface-variant" />
              <input
                type="text"
                placeholder="Search architecture..."
                className="bg-surface-container-high border border-white/10 rounded-full py-xs pl-9 pr-sm text-sm font-mono placeholder:text-outline focus:outline-none focus:ring-1 focus:ring-secondary w-60 transition-all"
              />
            </div>
            <button className="p-xs text-on-surface-variant hover:text-primary transition-colors rounded-full hover:bg-surface-container-high">
              <Bell size={20} />
            </button>
            <button className="p-xs text-on-surface-variant hover:text-primary transition-colors rounded-full hover:bg-surface-container-high">
              <Settings size={20} />
            </button>
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-primary to-secondary border border-white/10 ml-xs" />
          </div>
        </header>

        {/* Chat/Architecture toggle */}
        <div className="absolute top-[64px] left-0 right-0 z-30 px-md py-sm flex justify-center pointer-events-none">
          <div className="glass-panel p-1 rounded-full flex gap-1 pointer-events-auto">
            <Link href="/chat" className="px-md py-xs rounded-full font-mono text-xs text-on-surface-variant hover:text-on-surface transition-colors flex items-center gap-1">
              <MessageSquare size={16} /> Chat
            </Link>
            <button className="px-md py-xs rounded-full bg-surface-container-high text-secondary font-mono text-xs border border-white/10 flex items-center gap-1">
              <HubIcon size={16} className="text-secondary" /> Architecture
            </button>
          </div>
        </div>

        {/* Canvas */}
        <main className="flex-1 w-full h-full relative bg-grid-pattern pt-16 overflow-hidden">
          {/* Zoom controls */}
          <div className="absolute bottom-md left-md z-20 flex flex-col gap-xs glass-panel rounded-lg p-xs">
            <button
              onClick={() => setZoom((z) => Math.min(1.6, +(z + 0.15).toFixed(2)))}
              className="p-xs text-on-surface-variant hover:text-primary hover:bg-surface-container-high rounded-md transition-colors"
            >
              <ZoomIn size={20} />
            </button>
            <button
              onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.15).toFixed(2)))}
              className="p-xs text-on-surface-variant hover:text-primary hover:bg-surface-container-high rounded-md transition-colors"
            >
              <ZoomOut size={20} />
            </button>
            <div className="w-full h-[1px] bg-white/10 my-1" />
            <button
              onClick={resetView}
              title="Reset view"
              className="p-xs text-on-surface-variant hover:text-primary hover:bg-surface-container-high rounded-md transition-colors"
            >
              <Scan size={20} />
            </button>
          </div>

          {/* Minimap */}
          <div className="absolute bottom-md right-md z-20 w-[200px] h-[150px] glass-panel rounded-lg overflow-hidden border border-white/10">
            <div className="absolute inset-0 bg-surface-container-highest/50" />
            <div className="absolute top-[20%] left-[20%] w-[10%] h-[15%] bg-primary/40 rounded-sm" />
            <div className="absolute top-[40%] left-[40%] w-[20%] h-[20%] bg-secondary/40 rounded-sm" />
            <div className="absolute top-[70%] left-[30%] w-[15%] h-[10%] bg-primary/40 rounded-sm" />
            <div className="absolute top-[30%] left-[70%] w-[10%] h-[15%] bg-primary/40 rounded-sm" />
            <div className="absolute top-[10%] left-[10%] w-[60%] h-[60%] border border-secondary/80 bg-secondary/10 rounded pointer-events-none" />
          </div>

          {/* Diagram */}
          <div className="absolute inset-0 w-full h-full cursor-grab active:cursor-grabbing flex items-center justify-center pt-16 overflow-auto">
            <div
              className="relative w-[1200px] h-[800px] transition-transform duration-200"
              style={{ transform: `scale(${zoom})` }}
            >
              <svg className="absolute inset-0 w-full h-full pointer-events-none z-0" style={{ minWidth: 1200, minHeight: 800 }}>
                <path className="line-glow" d="M 400 200 C 400 300, 300 300, 300 400" fill="none" />
                <path className="line-glow" d="M 400 200 C 400 300, 500 300, 500 400" fill="none" />
                <path className="line-glow-cyan" d="M 500 450 C 500 550, 500 550, 500 650" fill="none" />
                <path className="line-glow" d="M 300 450 C 300 550, 450 550, 500 650" fill="none" />
                <path className="line-glow-cyan" d="M 400 200 C 400 300, 750 200, 750 300" fill="none" />
              </svg>

              <div className="relative w-full h-full z-10">
                {Object.entries(NODES).map(([key, n]) => {
                  const active = selected === key;
                  return (
                    <div
                      key={key}
                      onClick={() => {
                        setSelected(key);
                        setPanelOpen(true);
                      }}
                      className={`absolute ${n.pos} ${
                        key === "inference" ? "w-[240px]" : "w-[200px]"
                      } glass-panel glow-node rounded-xl p-md flex flex-col items-center gap-xs cursor-pointer transition-all ${
                        active ? "ring-2 ring-secondary" : ""
                      }`}
                    >
                      {n.pulse && (
                        <div className="absolute -top-2 -right-2 w-3 h-3 bg-secondary rounded-full animate-pulse shadow-[0_0_10px_#5de6ff]" />
                      )}
                      {key === "inference" ? (
                        <>
                          <div className="flex items-center gap-sm w-full">
                            <div className={`w-8 h-8 rounded-full flex items-center justify-center border ${n.iconWrap}`}>
                              <n.icon size={16} />
                            </div>
                            <div>
                              <h3 className="font-semibold text-sm">{n.label}</h3>
                              <p className="font-mono text-[10px] text-secondary">GPU Cluster Active</p>
                            </div>
                          </div>
                          <div className="w-full bg-surface-container-highest rounded p-2 border border-white/5">
                            <div className="flex justify-between items-center mb-1">
                              <span className="font-mono text-[10px] text-on-surface-variant">Load</span>
                              <span className="font-mono text-[10px] text-primary">78%</span>
                            </div>
                            <div className="w-full h-1 bg-surface-container rounded-full overflow-hidden">
                              <div className="h-full bg-gradient-to-r from-secondary to-primary w-[78%]" />
                            </div>
                          </div>
                        </>
                      ) : (
                        <>
                          <div className={`w-10 h-10 rounded-full flex items-center justify-center border ${n.iconWrap}`}>
                            <n.icon size={20} />
                          </div>
                          <h3 className="font-semibold text-sm">{n.label}</h3>
                          <div className="font-mono text-[10px] text-on-surface-variant bg-surface-container px-2 py-1 rounded">
                            {n.tag}
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Details panel */}
          {panelOpen ? (
            <aside className="absolute top-0 right-0 h-full w-[320px] glass-panel border-l border-white/10 flex flex-col z-30">
              <div className="p-md border-b border-white/10 flex justify-between items-center bg-surface-container/50">
                <h2 className="text-sm font-semibold flex items-center gap-xs">
                  <Info size={18} className="text-primary" /> Node Details
                </h2>
                <button
                  onClick={() => setPanelOpen(false)}
                  className="p-xs text-on-surface-variant hover:text-on-surface rounded-full"
                >
                  <X size={18} />
                </button>
              </div>
              <div className="p-md flex-1 overflow-y-auto">
                <div className="mb-lg">
                  <div className="flex items-center gap-sm mb-xs">
                    <div className="w-2 h-2 rounded-full bg-secondary animate-pulse" />
                    <h3 className="font-bold">{node.label}</h3>
                  </div>
                  <p className="font-mono text-sm text-on-surface-variant">{node.desc}</p>
                </div>
                <div className="space-y-sm">
                  <div className="bg-surface-container-highest p-sm rounded-lg border border-white/5">
                    <span className="font-mono text-[10px] text-outline mb-1 block">RUNTIME</span>
                    <span className="font-mono text-sm">{node.runtime}</span>
                  </div>
                  <div className="bg-surface-container-highest p-sm rounded-lg border border-white/5">
                    <span className="font-mono text-[10px] text-outline mb-1 block">REPLICAS</span>
                    <div className="flex items-center gap-xs">
                      <span className="font-mono text-sm">{node.replicas}</span>
                      <CheckCircle2 size={14} className="text-secondary" />
                    </div>
                  </div>
                </div>
                <div className="mt-lg">
                  <h4 className="font-mono text-[10px] text-outline mb-sm">RECENT LOGS</h4>
                  <div className="bg-surface-container-lowest p-sm rounded-lg border border-white/5 font-mono text-[11px] space-y-1">
                    {node.logs.map((log, i) => (
                      <div key={i} className={LEVEL_COLOR[log.level]}>
                        <span className="text-outline">{log.t}</span> {log.level}: {log.msg}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              <div className="p-sm border-t border-white/10 bg-surface-container/50">
                <button className="w-full bg-surface-container-high hover:bg-surface-bright font-mono text-xs py-xs rounded border border-white/10 transition-colors flex items-center justify-center gap-xs">
                  <Terminal size={16} /> View Full Logs
                </button>
              </div>
            </aside>
          ) : (
            <button
              onClick={() => setPanelOpen(true)}
              className="absolute top-md right-md z-30 glass-panel rounded-lg p-xs text-on-surface-variant hover:text-primary transition-colors"
              title="Open node details"
            >
              <Info size={20} />
            </button>
          )}
        </main>
      </div>
    </div>
  );
}
