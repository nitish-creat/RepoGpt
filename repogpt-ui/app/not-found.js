import Link from "next/link";

export const metadata = {
  title: "Page Not Found",
};

export default function NotFound() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#07070D] text-[#dfe2f3] px-4 py-12">
      <div className="w-full max-w-[28rem] rounded-2xl border border-white/10 bg-[#121524]/85 backdrop-blur-xl p-8 text-center shadow-[0_24px_80px_rgba(0,0,0,0.65)]">
        <p className="text-xs font-mono uppercase tracking-widest text-secondary mb-2">
          404 · Not Found
        </p>
        <h1 className="text-2xl sm:text-3xl font-bold text-white mb-3">
          This page could not be found
        </h1>
        <p className="text-sm text-[#cbc3d7] mb-7 leading-relaxed">
          The notebook or route you requested may have been deleted or moved.
        </p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            href="/app"
            className="btn-primary-gradient w-full sm:w-auto px-5 py-2.5 rounded-xl text-sm font-medium text-white transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
          >
            Open Notebooks
          </Link>
          <Link
            href="/"
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl border border-white/15 text-sm font-medium text-[#cbc3d7] hover:text-white hover:bg-white/[0.06] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            Back home
          </Link>
        </div>
      </div>
    </div>
  );
}
