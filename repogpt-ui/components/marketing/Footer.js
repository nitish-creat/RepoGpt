import Link from "next/link";
import { BrandLogo, Container } from "@/components/brand";
import { LINKS } from "@/lib/marketingContent";

export default function Footer() {
  return (
    <footer className="bg-[#07080A] text-[#A1A1AA] py-10">
      <Container>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <BrandLogo href="/" />

          <div className="flex flex-wrap items-center gap-6 brand-type-13">
            <Link
              href="/privacy"
              data-cursor-label="Open"
              className="inline-flex items-center min-h-[44px] hover:text-white transition-colors rounded-[4px] px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]"
            >
              Privacy
            </Link>
            <Link
              href="/terms"
              data-cursor-label="Open"
              className="inline-flex items-center min-h-[44px] hover:text-white transition-colors rounded-[4px] px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]"
            >
              Terms
            </Link>
            <a
              href={LINKS.githubRepo}
              target="_blank"
              rel="noopener noreferrer"
              data-cursor-label="GitHub"
              className="inline-flex items-center min-h-[44px] hover:text-white transition-colors rounded-[4px] px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#60A5FA]"
            >
              GitHub
            </a>
          </div>
        </div>
      </Container>
    </footer>
  );
}
