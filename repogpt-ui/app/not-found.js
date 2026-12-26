import { BrandLogo, BrandShell, Button, Eyebrow } from "@/components/brand";

export const metadata = {
  title: "Page Not Found",
};

export default function NotFound() {
  return (
    <BrandShell>
      <main className="min-h-screen flex flex-col items-center justify-center bg-[#07080A] text-[#F4F4F5] px-4 py-12">
        <div className="mb-8">
          <BrandLogo href="/" />
        </div>

        <div className="w-full max-w-[440px] rounded-[14px] border border-white/[0.10] bg-[#0E1013] p-8 text-center">
          <Eyebrow tone="accent" className="mb-2">
            404 · Not Found
          </Eyebrow>
          <h1 className="brand-type-32 text-white mb-3">
            This page could not be found
          </h1>
          <p className="brand-type-16 text-[#A1A1AA] mb-7">
            The notebook or route you requested may have been deleted or moved.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <Button variant="primary" surface="dark" href="/app" fullWidth>
              Open Notebooks
            </Button>
            <Button variant="ghost" surface="dark" href="/" fullWidth>
              Back home
            </Button>
          </div>
        </div>
      </main>
    </BrandShell>
  );
}
