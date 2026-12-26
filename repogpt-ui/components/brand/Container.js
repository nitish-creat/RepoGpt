export default function Container({ children, size = "default", className = "" }) {
  const maxWidthClass =
    size === "narrow" ? "max-w-[960px]" : "max-w-[1200px]";

  return (
    <div className={`w-full ${maxWidthClass} mx-auto px-4 sm:px-6 ${className}`.trim()}>
      {children}
    </div>
  );
}
