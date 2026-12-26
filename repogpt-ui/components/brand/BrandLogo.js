import Link from "next/link";

export default function BrandLogo({ href = "/", surface = "dark" }) {
  const textColor = surface === "dark" ? "text-white" : "text-[#0A0A0A]";
  const iconBox =
    surface === "dark"
      ? "bg-[#141414] border-[#262626] text-[#60A5FA]"
      : "bg-white border-[#E5E2DC] text-[#2563EB]";

  return (
    <Link
      href={href}
      className="inline-flex items-center gap-2.5 rounded-[6px] py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
    >
      <span
        className={`w-8 h-8 rounded-[6px] border flex items-center justify-center shrink-0 ${iconBox}`}
        aria-hidden="true"
      >
        <svg
          className="w-4 h-4"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M8 6h12" />
          <path d="M8 12h8" />
          <path d="M8 18h10" />
          <path d="M4 6h.01" />
          <path d="M4 12h.01" />
          <path d="M4 18h.01" />
        </svg>
      </span>
      <span className={`font-semibold text-[18px] tracking-tight ${textColor}`}>
        RepoGPT
      </span>
    </Link>
  );
}
