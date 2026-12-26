import Link from "next/link";
import { Loader2 } from "lucide-react";

const VARIANT_CLASSES = {
  primary:
    "bg-[#0A0A0A] text-white border border-[#0A0A0A] hover:bg-[#1F1F1F] active:bg-black rounded-[10px] shadow-[0_1px_2px_rgba(10,10,10,0.04)]",
  "primary-dark":
    "bg-white text-[#0A0A0A] border border-white hover:bg-[#E5E2DC] active:bg-[#D6D3CC] rounded-[10px] shadow-[0_1px_2px_rgba(0,0,0,0.2)]",
  ghost:
    "bg-transparent text-[#0A0A0A] border border-[#E5E2DC] hover:bg-white active:bg-[#EFECE6] rounded-[10px]",
  "ghost-dark":
    "bg-transparent text-white border border-white/20 hover:bg-white/10 active:bg-white/15 rounded-[10px]",
  "text-link":
    "bg-transparent text-[#2563EB] hover:text-[#1D4ED8] hover:underline px-2 rounded-[6px]",
  "text-link-dark":
    "bg-transparent text-[#60A5FA] hover:text-white hover:underline px-2 rounded-[6px]",
};

export default function Button({
  children,
  variant = "primary",
  surface = "light",
  href = null,
  type = "button",
  disabled = false,
  loading = false,
  loadingText = null,
  fullWidth = false,
  icon = null,
  className = "",
  onClick,
  ...rest
}) {
  const resolvedVariant =
    surface === "dark" &&
    (variant === "primary" || variant === "ghost" || variant === "text-link")
      ? `${variant}-dark`
      : variant;

  const isTextLink = variant === "text-link";
  const paddingClass = isTextLink ? "py-2 px-2" : "px-5 py-2.5";
  const widthClass = fullWidth ? "w-full" : "";
  const isDisabled = Boolean(disabled || loading);

  const baseClasses = [
    "inline-flex items-center justify-center gap-2.5 min-h-[44px] font-medium text-[15px] leading-none",
    "transition-[background-color,color,border-color,opacity] duration-150 motion-reduce:transition-none",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2",
    surface === "dark"
      ? "focus-visible:ring-offset-[#0A0A0A]"
      : "focus-visible:ring-offset-[#F5F3EF]",
    "disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer",
    VARIANT_CLASSES[resolvedVariant] || VARIANT_CLASSES.primary,
    paddingClass,
    widthClass,
    className,
  ]
    .filter(Boolean)
    .join(" ");

  const content = loading ? (
    <>
      <Loader2 size={17} className="animate-spin shrink-0" aria-hidden="true" />
      <span>{loadingText || children}</span>
    </>
  ) : (
    <>
      {icon && <span className="shrink-0 flex items-center">{icon}</span>}
      <span>{children}</span>
    </>
  );

  if (href && !isDisabled) {
    return (
      <Link href={href} className={baseClasses} {...rest}>
        {content}
      </Link>
    );
  }

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={loading ? "true" : undefined}
      onClick={onClick}
      className={baseClasses}
      {...rest}
    >
      {content}
    </button>
  );
}
