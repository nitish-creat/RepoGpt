import TabularNumber from "./TabularNumber";

export default function Stat({
  value,
  label,
  caption = null,
  measuredLocally = false,
  accent = true,
  className = "",
}) {
  const valueColor = accent ? "text-[#60A5FA]" : "text-white";

  return (
    <div className={`space-y-1 ${className}`.trim()}>
      <div className="flex items-baseline gap-2.5 flex-wrap">
        <TabularNumber
          value={value}
          className={`brand-type-32 font-semibold ${valueColor}`}
        />
        {measuredLocally && (
          <span className="font-brand-mono brand-type-13 text-[#A1A1AA]">
            measured locally
          </span>
        )}
      </div>
      {label && (
        <p className="brand-type-13 font-medium text-[#F4F4F5]">{label}</p>
      )}
      {caption && (
        <p className="brand-type-13 text-[#71717A]">{caption}</p>
      )}
    </div>
  );
}
