import Navbar from "@/components/marketing/Navbar";
import Hero from "@/components/marketing/Hero";
import ChatMockup from "@/components/marketing/ChatMockup";
import LogoMarquee from "@/components/marketing/LogoMarquee";
import StatsRow from "@/components/marketing/StatsRow";
import Features from "@/components/marketing/Features";
import HowItWorks from "@/components/marketing/HowItWorks";
import Testimonials from "@/components/marketing/Testimonials";
import Faq from "@/components/marketing/Faq";
import FinalCta from "@/components/marketing/FinalCta";
import Footer from "@/components/marketing/Footer";

export const metadata = {
  title: "RepoGPT — Talk to your codebase | AST-grounded Code Intelligence",
  description:
    "Chat with any GitHub repository or architectural spec. Receive deterministic, AST-verified answers with exact line citations and multi-format document analysis.",
  keywords: [
    "RepoGPT",
    "codebase chat",
    "AST code intelligence",
    "document analyzer",
    "code search",
    "developer tools",
  ],
  authors: [{ name: "RepoGPT Team" }],
  creator: "RepoGPT",
  publisher: "RepoGPT",
  openGraph: {
    title: "RepoGPT — Talk to your codebase",
    description:
      "Deterministic codebase intelligence. Grounded in AST syntax, interactive symbol graphs, and document analysis.",
    url: "https://repogpt.dev",
    siteName: "RepoGPT",
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "RepoGPT — Talk to your codebase",
    description:
      "Deterministic codebase intelligence. Grounded in AST syntax, interactive symbol graphs, and document analysis.",
  },
  alternates: {
    canonical: "/",
  },
};

export default function MarketingPage() {
  return (
    <div className="min-h-screen bg-[#07070D] text-[#dfe2f3] selection:bg-primary/30 selection:text-white relative overflow-hidden">
      {/* Background radial gradient mesh */}
      <div
        className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(ellipse_80%_80%_at_50%_-20%,rgba(120,90,255,0.15),rgba(255,255,255,0))]"
        aria-hidden="true"
      />

      {/* Global Header / Navigation */}
      <Navbar />

      {/* Main Content Sections */}
      <main id="main-content" className="relative z-10 flex flex-col">
        {/* 1. Hero */}
        <Hero />

        {/* 2. Interactive Chat Mockup with AST Line Citations */}
        <ChatMockup />

        {/* 3. Social Proof Logo Marquee */}
        <LogoMarquee />

        {/* 4. Real-time Animated Metric Stats */}
        <StatsRow />

        {/* 5. 6 Bento Feature Cards */}
        <Features />

        {/* 6. 3-Step Workflow Pipeline */}
        <HowItWorks />

        {/* 7. Engineering Testimonials */}
        <Testimonials />

        {/* 9. Accessible FAQ Accordion */}
        <Faq />

        {/* 10. High-Impact Final Conversion Call-to-Action */}
        <FinalCta />
      </main>

      {/* Global Footer */}
      <Footer />
    </div>
  );
}
