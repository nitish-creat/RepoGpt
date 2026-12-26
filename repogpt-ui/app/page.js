import { BrandShell } from "@/components/brand";
import SmoothScroll from "@/components/marketing/SmoothScroll";
import InspectCursor from "@/components/marketing/InspectCursor";
import Navbar from "@/components/marketing/Navbar";
import Hero from "@/components/marketing/Hero";
import PinnedStory from "@/components/marketing/PinnedStory";
import MeasuredSection from "@/components/marketing/MeasuredSection";
import BuiltBySection from "@/components/marketing/BuiltBySection";
import Faq from "@/components/marketing/Faq";
import FinalCta from "@/components/marketing/FinalCta";
import Footer from "@/components/marketing/Footer";

export const metadata = {
  title: {
    absolute: "RepoGPT — Answers you can inspect",
  },
  description:
    "RepoGPT turns GitHub repos and documents into a notebook you can chat with. Every answer cites the exact file, line or page.",
  openGraph: {
    title: "RepoGPT — Answers you can inspect",
    description:
      "Chat with GitHub repos and documents in one notebook. Every answer cites the exact file, line or page.",
    url: "/",
    siteName: "RepoGPT",
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "RepoGPT — Answers you can inspect",
    description:
      "Chat with GitHub repos and documents in one notebook. Every answer cites the exact file, line or page.",
  },
  alternates: {
    canonical: "/",
  },
};

export default function HomePage() {
  return (
    <BrandShell>
      <SmoothScroll />
      <InspectCursor />

      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:px-4 focus:py-2 focus:rounded-[10px] focus:bg-[#2563EB] focus:text-white focus:text-[14px] focus:font-medium focus:outline-none focus:ring-2 focus:ring-white"
      >
        Skip to content
      </a>

      <Navbar />

      <main id="main-content">
        <Hero />
        <PinnedStory />
        <MeasuredSection />
        <BuiltBySection />
        <Faq />
        <FinalCta />
      </main>

      <Footer />
    </BrandShell>
  );
}
