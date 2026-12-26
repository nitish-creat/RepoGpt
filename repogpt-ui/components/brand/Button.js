import Link from "next/link";
import { Loader2 } from "lucide-react";

const VARIANT_CLASSES = {
  primary:
    "bg-white text-[#07080A] border border-white hover:bg-[#F4F4F5] active:bg-[#E4E4E7] rounded-[10px] shadow-[0_1px_2px_rgba(0,0,0,0.28)]",
  ghost:
    "bg-transparent text-[#F4F4F5] border border-white/[0.14] hover:bg-[#15181D] hover:border-white/[0.24] active:bg-[#1C2027] rounded-[10px]",
  "text-link":
    "bg-transparent text-[#60A5FA] hover:text-white hover:underline px-2 rounded-[6px]",
};

export default function Button({
  children,
  variant = "primary",
  surface = "dark",
  href = null,
  type = "button",
  disabled = false,
  loading = false,
  loadingText = null,
  fullWidth = false,
  icon = null,
  cursorLabel = null,
  className = "",
  onClick,
  ...rest
}) {
  const isTextLink = variant === "text-link";
  const paddingClass = isTextLink ? "py-2 px-2" : "px-5 py-2.5";
  const widthClass = fullWidth ? "w-full" : "";
  const isDisabled = Boolean(disabled || loading);

  const baseClasses = [
    "inline-flex items-center justify-center gap-2.5 min-h-[44px] font-medium text-[15px] leading-none",
    "transition-[background-color,color,border-color,opacity,transform] duration-150 motion-reduce:transition-none",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA] focus-visible:ring-offset-2",
    surface === "dark"
      ? "focus-visible:ring-offset-[#07080A]"
      : "focus-visible:ring-offset-[#0E1013]",
    "disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer",
    VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary,
    paddingClass,
    widthClass,
    className,
  ]
    .filter(Boolean)
    .join(" ");

  const cursorAttrs = cursorLabel ? { "data-cursor-label": cursorLabel } : {};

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
      <Link href={href} className={baseClasses} {...cursorAttrs} {...rest}>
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
      {...cursorAttrs}
      {...rest}
    >
      {content}
    </button>
  );
}
