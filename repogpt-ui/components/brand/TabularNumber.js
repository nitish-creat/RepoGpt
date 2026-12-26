export default function TabularNumber({ value, className = "" }) {
  const str = String(value ?? "");
  const parts = str.split(".");

  return (
    <span className={`font-brand-mono tabular-nums ${className}`.trim()}>
      {parts.map((part, idx) => (
        <span key={`${idx}-${part}`}>
          {idx > 0 && (
            <span className="inline-block tracking-normal mx-[-0.1em]">.</span>
          )}
          {part}
        </span>
      ))}
    </span>
  );
}
