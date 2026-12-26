import Link from "next/link";
import { BrandLogo, Container } from "@/components/brand";
import { LINKS } from "@/lib/marketingContent";

export default function Footer() {
  return (
    <footer className="bg-[#F5F3EF] border-t border-[#E5E2DC] py-10">
      <Container className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div className="space-y-1.5">
          <BrandLogo href="/" surface="light" />
          <p className="brand-type-13 text-[#6B6B6B]">
            Grounded Q&amp;A for public GitHub repositories and documents.
          </p>
        </div>

        <nav
          aria-label="Footer navigation"
          className="flex flex-wrap items-center gap-6"
        >
          <Link
            href="/privacy"
            className="inline-flex items-center min-h-[44px] brand-type-13 text-[#6B6B6B] hover:text-[#0A0A0A] transition-colors rounded-[4px] px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
          >
            Privacy
          </Link>
          <Link
            href="/terms"
            className="inline-flex items-center min-h-[44px] brand-type-13 text-[#6B6B6B] hover:text-[#0A0A0A] transition-colors rounded-[4px] px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
          >
            Terms
          </Link>
          <a
            href={LINKS.githubRepo}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center min-h-[44px] brand-type-13 text-[#6B6B6B] hover:text-[#0A0A0A] transition-colors rounded-[4px] px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
          >
            GitHub
          </a>
        </nav>
      </Container>
    </footer>
  );
}
