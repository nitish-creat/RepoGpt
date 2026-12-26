import { brandFontVariablesClass } from "@/lib/brandFonts";

export default function BrandShell({ children, className = "" }) {
  return (
    <div
      className={`${brandFontVariablesClass} brand min-h-screen antialiased ${className}`.trim()}
    >
      {children}
    </div>
  );
}
