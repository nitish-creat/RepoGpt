export default function Eyebrow({
  children,
  tone = "default",
  className = "",
}) {
  const toneClass =
    tone === "accent"
      ? "text-[#60A5FA]"
      : tone === "muted"
      ? "text-[#71717A]"
      : "text-[#A1A1AA]";

  return (
    <p
      className={`font-brand-mono brand-type-13 uppercase tracking-[0.08em] ${toneClass} ${className}`.trim()}
    >
      {children}
    </p>
  );
}
