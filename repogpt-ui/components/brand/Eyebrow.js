export default function Eyebrow({
  children,
  tone = "default",
  className = "",
}) {
  const toneClass =
    tone === "dark"
      ? "text-[#A1A1AA]"
      : tone === "accent"
      ? "text-[#2563EB]"
      : "text-[#6B6B6B]";

  return (
    <p
      className={`font-brand-mono brand-type-13 uppercase tracking-[0.08em] ${toneClass} ${className}`.trim()}
    >
      {children}
    </p>
  );
}
