export default function MascotFallback({ className = "" }) {
  return (
    <div
      data-testid="mascot-fallback"
      aria-hidden="true"
      className={`flex items-center justify-center w-full h-full ${className}`.trim()}
    >
      <svg
        viewBox="0 0 220 240"
        className="w-[180px] sm:w-[210px] h-auto"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Antenna */}
        <line
          x1="110"
          y1="26"
          x2="110"
          y2="48"
          stroke="#71717A"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <circle cx="110" cy="22" r="7" fill="#60A5FA" />

        {/* Notebook body */}
        <rect
          x="52"
          y="48"
          width="116"
          height="148"
          rx="18"
          fill="#171920"
          stroke="#3F3F46"
          strokeWidth="3"
        />
        {/* Spine */}
        <rect
          x="52"
          y="48"
          width="20"
          height="148"
          rx="10"
          fill="#27272A"
          stroke="#3F3F46"
          strokeWidth="2"
        />
        {/* Cream paper edge on right */}
        <rect x="162" y="62" width="10" height="120" rx="4" fill="#F5F3EF" />
        {/* Blue bookmark ribbon */}
        <path d="M132 194v22l8-6 8 6v-22H132Z" fill="#3B82F6" />

        {/* Visor / face screen */}
        <rect
          x="82"
          y="88"
          width="74"
          height="44"
          rx="12"
          fill="#0A0A0A"
          stroke="#27272A"
          strokeWidth="2"
        />
        {/* Friendly eyes */}
        <circle cx="104" cy="110" r="6" fill="#60A5FA" />
        <circle cx="134" cy="110" r="6" fill="#60A5FA" />

        {/* Subtle code lines below visor */}
        <rect x="86" y="148" width="54" height="5" rx="2.5" fill="#3F3F46" />
        <rect x="86" y="160" width="38" height="5" rx="2.5" fill="#27272A" />
      </svg>
    </div>
  );
}
