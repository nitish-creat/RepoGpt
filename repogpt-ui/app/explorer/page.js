"use client";

import { useState } from "react";
import Sidebar from "@/components/Sidebar";
import TopNav from "@/components/TopNav";
import PreviewBadge from "@/components/PreviewBadge";
import {
  ChevronRight,
  Folder,
  FileCode,
  FileText,
  Braces,
  X,
  Sparkles,
  Send,
  Info,
} from "lucide-react";

const FILES = {
  "Layout.html": {
    icon: FileCode,
    color: "text-[#e34c26]",
    lines: [
      { t: "outline", c: "<!-- Example of Layout Component -->" },
      { t: "html", c: '<div class="glass-panel p-md rounded-xl">' },
      { t: "html", c: "  <header>" },
      { t: "html", c: '    <h1 class="font-headline-md text-primary">Dashboard</h1>' },
      { t: "html", c: "  </header>" },
      { t: "html", c: "  " },
      { t: "html", c: '  <main class="mt-lg grid grid-cols-12 gap-gutter">' },
      { t: "html", c: '    <div class="col-span-8">' },
      { t: "muted", c: "      Content goes here..." },
      { t: "html", c: "    </div>" },
      { t: "html", c: "  </main>" },
      { t: "html", c: "</div>" },
    ],
  },
  "Button.js": {
    icon: Braces,
    color: "text-secondary",
    lines: [
      { t: "outline", c: "// Reusable button primitive" },
      { t: "html", c: "export function Button({ children, onClick }) {" },
      { t: "html", c: "  return (" },
      { t: "html", c: '    <button className="btn-primary-gradient" onClick={onClick}>' },
      { t: "html", c: "      {children}" },
      { t: "html", c: "    </button>" },
      { t: "html", c: "  );" },
      { t: "html", c: "}" },
    ],
  },
  "styles.css": {
    icon: FileText,
    color: "text-[#2965f1]",
    lines: [
      { t: "outline", c: "/* Glass panel utility */" },
      { t: "html", c: ".glass-panel {" },
      { t: "html", c: "  background: rgba(23, 27, 40, 0.6);" },
      { t: "html", c: "  backdrop-filter: blur(12px);" },
      { t: "html", c: "  border: 1px solid rgba(255,255,255,0.1);" },
      { t: "html", c: "}" },
    ],
  },
};

const LINE_COLOR = {
  outline: "text-outline-variant",
  muted: "text-on-surface-variant",
  html: "",
};

export default function ExplorerPage() {
  const [openTabs, setOpenTabs] = useState(["Layout.html", "Button.js"]);
  const [activeFile, setActiveFile] = useState("Layout.html");
  const [srcOpen, setSrcOpen] = useState(true);
  const [componentsOpen, setComponentsOpen] = useState(true);
  const [aiQuery, setAiQuery] = useState("");
  const [aiStatus, setAiStatus] = useState("");

  function openFile(name) {
    setActiveFile(name);
    setOpenTabs((prev) => (prev.includes(name) ? prev : [...prev, name]));
  }

  function closeTab(name, e) {
    e.stopPropagation();
    setOpenTabs((prev) => prev.filter((f) => f !== name));
    if (activeFile === name) {
      const remaining = openTabs.filter((f) => f !== name);
      setActiveFile(remaining[0] || null);
    }
  }

  function askAi() {
    if (!aiQuery.trim()) return;
    setAiStatus(`Refactoring ${activeFile}...`);
    setTimeout(() => setAiStatus(`Done. "${activeFile}" refactored per your request.`), 1300);
    setAiQuery("");
  }

  const file = activeFile ? FILES[activeFile] : null;

  return (
    <div className="flex h-screen w-screen overflow-hidden">
      <Sidebar activeHref="/explorer" />

      <div className="ml-[240px] flex-1 flex h-full">
        {/* File tree sidebar */}
        <aside className="w-[320px] h-full glass-panel flex flex-col border-r border-white/10 z-30 flex-shrink-0 mt-16">
          <div className="p-sm border-b border-white/5 flex flex-col gap-2">
            <div className="mt-2 bg-surface-container-high rounded-md p-2 flex items-center justify-between cursor-pointer hover:bg-surface-bright transition-colors border border-white/5">
              <div className="flex items-center gap-2">
                <FileCode size={18} className="text-secondary" />
                <div className="flex flex-col">
                  <span className="font-mono text-sm leading-tight">feature/ai-integration</span>
                  <span className="text-[10px] text-on-surface-variant uppercase tracking-wider">
                    Current Branch
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto py-2">
            {/* src folder */}
            <div
              onClick={() => setSrcOpen((v) => !v)}
              className="file-tree-item flex items-center px-2 py-1 cursor-pointer font-mono text-sm"
            >
              <ChevronRight size={16} className={`mr-1 text-on-surface-variant transition-transform ${srcOpen ? "rotate-90" : ""}`} />
              <Folder size={16} className="mr-2 text-secondary" />
              <span>src</span>
            </div>

            {srcOpen && (
              <div className="ml-6 border-l border-white/5 pl-2">
                {/* components folder */}
                <div
                  onClick={() => setComponentsOpen((v) => !v)}
                  className="file-tree-item flex items-center px-2 py-1 cursor-pointer font-mono text-sm"
                >
                  <ChevronRight size={16} className={`mr-1 text-on-surface-variant transition-transform ${componentsOpen ? "rotate-90" : ""}`} />
                  <Folder size={16} className="mr-2 text-primary" />
                  <span>components</span>
                </div>

                {componentsOpen && (
                  <div className="ml-6 border-l border-white/5 pl-2">
                    {["Button.js", "Layout.html", "styles.css"].map((name) => {
                      const f = FILES[name];
                      const active = activeFile === name;
                      return (
                        <div
                          key={name}
                          onClick={() => openFile(name)}
                          className={`file-tree-item flex items-center px-2 py-1 cursor-pointer font-mono text-sm ${active ? "active" : ""}`}
                        >
                          <f.icon size={16} className={`mr-2 ${f.color}`} />
                          <span>{name}</span>
                          {name === "Layout.html" && <span className="ml-auto w-2 h-2 rounded-full bg-secondary" />}
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="file-tree-item flex items-center px-2 py-1 cursor-pointer font-mono text-sm">
                  <Braces size={16} className="mr-2 text-secondary" />
                  <span>index.js</span>
                </div>
              </div>
            )}

            <div className="file-tree-item flex items-center px-2 py-1 cursor-pointer font-mono text-sm">
              <ChevronRight size={16} className="mr-1 text-on-surface-variant" />
              <Folder size={16} className="mr-2 text-on-surface-variant" />
              <span>public</span>
            </div>
            <div className="file-tree-item flex items-center px-2 py-1 cursor-pointer font-mono text-sm" style={{ marginLeft: 22 }}>
              <FileText size={16} className="mr-2 text-on-surface-variant" />
              <span>.gitignore</span>
            </div>
            <div className="file-tree-item flex items-center px-2 py-1 cursor-pointer font-mono text-sm" style={{ marginLeft: 22 }}>
              <FileText size={16} className="mr-2 text-primary" />
              <span>README.md</span>
            </div>
            <div className="file-tree-item flex items-center px-2 py-1 cursor-pointer font-mono text-sm" style={{ marginLeft: 22 }}>
              <Braces size={16} className="mr-2 text-[#cb3837]" />
              <span>package.json</span>
            </div>
          </div>

          {/* Codebase health */}
          <div className="p-md border-t border-white/5 bg-surface-container-lowest/50">
            <div className="font-mono text-[11px] tracking-wide text-on-surface-variant mb-4 flex items-center justify-between">
              <span>CODEBASE HEALTH</span>
              <Info size={16} className="cursor-help" />
            </div>
            <div className="flex items-center gap-md">
              <div className="relative w-20 h-20 flex-shrink-0">
                <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                  <circle cx="50" cy="50" r="40" fill="none" stroke="var(--color-surface-container-high)" strokeWidth="8" />
                  <circle
                    cx="50"
                    cy="50"
                    r="40"
                    fill="none"
                    stroke="#a3e635"
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray="251.2"
                    strokeDashoffset={251.2 - (251.2 * 78) / 100}
                  />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="text-2xl font-semibold">78</span>
                </div>
              </div>
              <div className="flex flex-col gap-2 flex-1">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs text-on-surface-variant">Coverage</span>
                  <span className="font-mono text-xs text-[#a3e635]">82%</span>
                </div>
                <div className="w-full bg-surface-container-high h-1 rounded-full overflow-hidden">
                  <div className="bg-[#a3e635] h-full w-[82%]" />
                </div>
                <div className="flex items-center justify-between mt-1">
                  <span className="font-mono text-xs text-on-surface-variant">Complexity</span>
                  <span className="font-mono text-xs text-secondary">A-</span>
                </div>
              </div>
            </div>
          </div>
        </aside>

        {/* Editor area */}
        <main className="flex-1 bg-[#0A0E1A] flex flex-col relative">
          <TopNav
            active="Repositories"
            searchPlaceholder="Search files, commits..."
            extraContent={<PreviewBadge />}
          />

          <div className="mt-16 p-lg flex-1 overflow-y-auto">
            <div className="max-w-4xl mx-auto glass-panel rounded-xl overflow-hidden">
              <div className="flex bg-surface-container-lowest border-b border-white/10">
                {openTabs.map((name) => {
                  const f = FILES[name];
                  const active = activeFile === name;
                  return (
                    <div
                      key={name}
                      onClick={() => setActiveFile(name)}
                      className={`px-md py-2 border-r border-white/10 flex items-center gap-2 cursor-pointer transition-colors ${
                        active
                          ? "bg-surface-container-low border-t-2 border-t-primary"
                          : "text-on-surface-variant hover:bg-surface-container-high"
                      }`}
                    >
                      <f.icon size={16} className={f.color} />
                      <span className="font-mono text-sm">{name}</span>
                      <button
                        onClick={(e) => closeTab(name, e)}
                        className="ml-2 hover:bg-white/10 rounded-full w-4 h-4 flex items-center justify-center"
                      >
                        <X size={12} />
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="p-md font-mono text-sm bg-[#0d1117] leading-loose relative min-h-[500px] flex">
                {file ? (
                  <>
                    <div className="w-12 flex-shrink-0 border-r border-white/5 flex flex-col text-right pr-2 text-outline-variant text-xs">
                      {file.lines.map((_, i) => (
                        <span key={i}>{i + 1}</span>
                      ))}
                    </div>
                    <pre className="pl-4 flex-1 overflow-x-auto">
                      <code>
                        {file.lines.map((line, i) => (
                          <span key={i} className={LINE_COLOR[line.t]}>
                            {line.c}
                            {"\n"}
                          </span>
                        ))}
                      </code>
                    </pre>
                  </>
                ) : (
                  <div className="flex-1 flex items-center justify-center text-on-surface-variant text-sm">
                    No file open — pick one from the explorer.
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Floating AI input */}
          <div className="absolute bottom-md left-1/2 -translate-x-1/2 w-[600px] glass-panel rounded-full p-2 flex items-center shadow-[0_0_20px_rgba(139,92,246,0.15)] z-50">
            <Sparkles size={18} className="text-primary ml-3 mr-2 animate-pulse" />
            <input
              type="text"
              value={aiQuery}
              onChange={(e) => setAiQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && askAi()}
              placeholder={aiStatus || "Ask RepoGPT to refactor this component..."}
              className="flex-1 bg-transparent border-none focus:ring-0 focus:outline-none font-mono text-sm placeholder:text-on-surface-variant/50"
            />
            <button
              onClick={askAi}
              className="bg-gradient-to-r from-inverse-primary to-primary-container text-white p-2 rounded-full hover:brightness-110 transition-all flex items-center justify-center w-8 h-8"
            >
              <Send size={16} />
            </button>
          </div>
        </main>
      </div>
    </div>
  );
}
