import { BrandShell } from "@/components/brand";
import Navbar from "@/components/marketing/Navbar";
import Hero from "@/components/marketing/Hero";
import StoryChapters from "@/components/marketing/StoryChapters";
import ResultsSection from "@/components/marketing/ResultsSection";
import BuiltBySection from "@/components/marketing/BuiltBySection";
import Faq from "@/components/marketing/Faq";
import FinalCta from "@/components/marketing/FinalCta";
import Footer from "@/components/marketing/Footer";

export const metadata = {
  title: {
    absolute: "RepoGPT — Ask your code and documents anything",
  },
  description:
    "Chat with GitHub repos, PDFs, DOCX, Markdown, and text in one notebook. Every answer cites a verified line, file, or page.",
  openGraph: {
    title: "RepoGPT — Ask your code and documents anything",
    description:
      "Chat with GitHub repos, PDFs, DOCX, Markdown, and text in one notebook. Every answer cites a verified line, file, or page.",
    url: "/",
    siteName: "RepoGPT",
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "RepoGPT — Ask your code and documents anything",
    description:
      "Chat with GitHub repos, PDFs, DOCX, Markdown, and text in one notebook. Every answer cites a verified line, file, or page.",
  },
  alternates: {
    canonical: "/",
  },
};

export default function HomePage() {
  return (
    <BrandShell>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:px-4 focus:py-2 focus:rounded-[10px] focus:bg-[#3B82F6] focus:text-white focus:text-[14px] focus:font-medium focus:outline-none focus:ring-2 focus:ring-white"
      >
        Skip to content
      </a>

      <Navbar />

      <main id="main-content">
        <Hero />
        <StoryChapters />
        <ResultsSection />
        <BuiltBySection />
        <Faq />
        <FinalCta />
      </main>

      <Footer />
    </BrandShell>
  );
}
