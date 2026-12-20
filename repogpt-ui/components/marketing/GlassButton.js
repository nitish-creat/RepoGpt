"use client";

import Link from "next/link";

export default function GlassButton({
  children,
  href,
  onClick,
  variant = "primary", // "primary" | "secondary" | "ghost"
  size = "md", // "sm" | "md" | "lg"
  className = "",
  disabled = false,
  icon,
  iconPosition = "right",
  target,
  rel,
  ariaLabel,
}) {
  const sizeClasses = {
    sm: "px-3.5 py-1.5 text-xs rounded-lg gap-1.5 font-medium",
    md: "px-5 py-2.5 text-sm rounded-xl gap-2 font-medium",
    lg: "px-7 py-3.5 text-base rounded-xl gap-2.5 font-semibold",
  };

  const variantClasses = {
    primary:
      "bg-gradient-to-r from-[#a078ff] to-[#6d3bd7] text-white shadow-[0_0_20px_rgba(160,120,255,0.25)] hover:shadow-[0_0_28px_rgba(160,120,255,0.45)] hover:brightness-110 active:scale-[0.98] border border-white/20",
    secondary:
      "bg-[rgba(23,27,40,0.65)] hover:bg-[rgba(38,42,55,0.85)] text-[#dfe2f3] hover:text-white border border-white/10 hover:border-[#5de6ff]/40 shadow-sm active:scale-[0.98]",
    ghost:
      "bg-transparent hover:bg-white/[0.06] text-[#cbc3d7] hover:text-white border border-transparent active:scale-[0.98]",
  };

  const baseClasses = `glass-shine-btn inline-flex items-center justify-center transition-all duration-200 select-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none ${sizeClasses[size] || sizeClasses.md} ${variantClasses[variant] || variantClasses.primary} ${className}`;

  const content = (
    <>
      {icon && iconPosition === "left" && (
        <span className="shrink-0 transition-transform duration-200 group-hover:-translate-x-0.5">
          {icon}
        </span>
      )}
      <span>{children}</span>
      {icon && iconPosition === "right" && (
        <span className="shrink-0 transition-transform duration-200 group-hover:translate-x-0.5">
          {icon}
        </span>
      )}
    </>
  );

  if (href && !disabled) {
    const isExternal = href.startsWith("http");
    if (isExternal) {
      return (
        <a
          href={href}
          target={target || "_blank"}
          rel={rel || "noopener noreferrer"}
          className={`group ${baseClasses}`}
          aria-label={ariaLabel}
        >
          {content}
        </a>
      );
    }
    return (
      <Link href={href} className={`group ${baseClasses}`} aria-label={ariaLabel}>
        {content}
      </Link>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`group ${baseClasses}`}
      aria-label={ariaLabel}
    >
      {content}
    </button>
  );
}

