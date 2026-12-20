"use client";

import { useState } from "react";
import { Copy, Check } from "lucide-react";

/**
 * Splits raw LLM output into alternating text/code segments by matching
 * markdown-style fenced code blocks (```lang\n...\n```). Ollama returns
 * plain markdown text, not structured JSON, so this is the simplest
 * reliable way to tell "this part is code" from "this part is prose"
 * without asking the model to change its output format.
 */
function parseMessageContent(text) {
  if (!text || typeof text !== "string") return [];
  const parts = [];
  const codeBlockRegex = /```(\w+)?\n?([\s\S]*?)```/g;
  let lastIndex = 0;
  let match;

  while ((match = codeBlockRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push({ type: "text", content: text.slice(lastIndex, match.index) });
    }
    parts.push({ type: "code", lang: match[1] || "text", content: match[2].trim() });
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < text.length) {
    parts.push({ type: "text", content: text.slice(lastIndex) });
  }
  return parts.length ? parts : [{ type: "text", content: text }];
}

// ---------------------------------------------------------------------------
// Inline markdown renderer
// ---------------------------------------------------------------------------
// Renders bold, inline `code spans`, and [source: ...] citations within a
// single line of prose. Processes in order: bold → inline code → citations.

function renderInlineMarkdown(line, lineIdx) {
  // Split by bold (**...**) first, then process each segment for code/citations
  const boldParts = line.split(/(\*\*[^*]+\*\*)/g);
  const elements = [];

  boldParts.forEach((part, i) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      elements.push(
        <strong key={`${lineIdx}-b-${i}`} className="text-on-surface font-semibold">
          {part.slice(2, -2)}
        </strong>
      );
    } else {
      // Now split by inline code
      const codeParts = part.split(/(`[^`\n]+`)/g);
      codeParts.forEach((seg, j) => {
        if (seg.startsWith("`") && seg.endsWith("`") && seg.length > 1) {
          elements.push(
            <code
              key={`${lineIdx}-c-${i}-${j}`}
              className="bg-surface-container-high text-secondary px-1.5 py-0.5 rounded font-mono text-[0.85em]"
            >
              {seg.slice(1, -1)}
            </code>
          );
        } else if (seg) {
          elements.push(<span key={`${lineIdx}-t-${i}-${j}`}>{seg}</span>);
        }
      });
    }
  });

  return elements;
}

// ---------------------------------------------------------------------------
// Block-level markdown renderer for prose sections
// ---------------------------------------------------------------------------
// Handles: headings (##), bullet lists (- / *), numbered lists (1.),
// blank-line paragraph breaks, and inline formatting within each line.

function ProseBlock({ content }) {
  const lines = content.split("\n");
  const elements = [];
  let listItems = [];
  let listType = null; // "ul" | "ol"
  let key = 0;

  function flushList() {
    if (listItems.length === 0) return;
    if (listType === "ol") {
      elements.push(
        <ol key={`ol-${key++}`} className="list-decimal list-outside ml-5 space-y-1 text-on-surface/90 leading-relaxed">
          {listItems}
        </ol>
      );
    } else {
      elements.push(
        <ul key={`ul-${key++}`} className="list-disc list-outside ml-5 space-y-1 text-on-surface/90 leading-relaxed">
          {listItems}
        </ul>
      );
    }
    listItems = [];
    listType = null;
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // Skip fully blank lines (they act as paragraph separators)
    if (!trimmed) {
      flushList();
      continue;
    }

    // Headings: ### Heading
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      flushList();
      const level = headingMatch[1].length;
      const text = headingMatch[2];
      const sizes = {
        1: "text-base font-bold text-on-surface",
        2: "text-[15px] font-semibold text-on-surface",
        3: "text-sm font-semibold text-on-surface/90",
        4: "text-sm font-medium text-on-surface/80",
      };
      elements.push(
        <p key={`h-${key++}`} className={`${sizes[level] || sizes[4]} mt-1`}>
          {renderInlineMarkdown(text, i)}
        </p>
      );
      continue;
    }

    // Unordered list: - item or * item
    const ulMatch = trimmed.match(/^[-*]\s+(.+)$/);
    if (ulMatch) {
      if (listType !== "ul") flushList();
      listType = "ul";
      listItems.push(
        <li key={`li-${key++}`}>{renderInlineMarkdown(ulMatch[1], i)}</li>
      );
      continue;
    }

    // Ordered list: 1. item
    const olMatch = trimmed.match(/^\d+\.\s+(.+)$/);
    if (olMatch) {
      if (listType !== "ol") flushList();
      listType = "ol";
      listItems.push(
        <li key={`li-${key++}`}>{renderInlineMarkdown(olMatch[1], i)}</li>
      );
      continue;
    }

    // Regular paragraph line
    flushList();
    elements.push(
      <p key={`p-${key++}`} className="text-on-surface/90 leading-relaxed">
        {renderInlineMarkdown(trimmed, i)}
      </p>
    );
  }

  flushList();
  return <>{elements}</>;
}

// ---------------------------------------------------------------------------
// Code block with copy button — unchanged functionally
// ---------------------------------------------------------------------------

function CodeBlock({ lang, content }) {
  const [copied, setCopied] = useState(false);

  function handleCopy() {
    navigator.clipboard?.writeText(content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="rounded-lg overflow-hidden border border-white/10">
      <div className="flex items-center justify-between px-sm py-1.5 bg-surface-container-high font-mono text-xs text-on-surface-variant">
        <span className="uppercase tracking-wide">{lang}</span>
        <button
          onClick={handleCopy}
          className="flex items-center gap-1 hover:text-primary transition-colors"
        >
          {copied ? (
            <>
              <Check size={13} className="text-secondary" />
              <span className="text-secondary">Copied</span>
            </>
          ) : (
            <>
              <Copy size={13} />
              Copy
            </>
          )}
        </button>
      </div>
      <pre className="bg-[#0a0e1a] p-sm font-mono text-xs overflow-x-auto text-on-surface-variant leading-relaxed">
        <code>{content}</code>
      </pre>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Top-level component
// ---------------------------------------------------------------------------

export default function MessageContent({ text }) {
  const parts = parseMessageContent(text);
  return (
    <div className="flex flex-col gap-3">
      {parts.map((part, i) =>
        part.type === "code" ? (
          <CodeBlock key={i} lang={part.lang} content={part.content} />
        ) : (
          part.content.trim() && <ProseBlock key={i} content={part.content} />
        )
      )}
    </div>
  );
}
