export default function Stat({
  value,
  label,
  caption = null,
  measuredLocally = false,
  surface = "light",
  accent = true,
  className = "",
}) {
  const valueColor = accent
    ? surface === "dark"
      ? "text-[#60A5FA]"
      : "text-[#2563EB]"
    : surface === "dark"
    ? "text-white"
    : "text-[#0A0A0A]";

  const labelColor = surface === "dark" ? "text-[#E5E5E5]" : "text-[#0A0A0A]";
  const captionColor = surface === "dark" ? "text-[#A1A1AA]" : "text-[#6B6B6B]";

  return (
    <div className={`space-y-1 ${className}`.trim()}>
      <div className="flex items-baseline gap-2.5 flex-wrap">
        <span
          className={`font-brand-mono brand-type-32 tabular-nums font-semibold ${valueColor}`}
        >
          {value}
        </span>
        {measuredLocally && (
          <span className={`font-brand-mono brand-type-13 ${captionColor}`}>
            measured locally
          </span>
        )}
      </div>
      {label && (
        <p className={`brand-type-13 font-medium ${labelColor}`}>{label}</p>
      )}
      {caption && (
        <p className={`brand-type-13 ${captionColor}`}>{caption}</p>
      )}
    </div>
  );
}
