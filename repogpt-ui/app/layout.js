import "./globals.css";

const siteUrl = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://repogpt.vercel.app"
).replace(/\/$/, "");

export const metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "RepoGPT — Talk to your codebase & docs",
    template: "%s | RepoGPT",
  },
  description:
    "Notebook workspace for GitHub repositories and technical documents. Source-grounded Q&A with verified file, line, and page citations, mind maps, and architecture diagrams.",
  openGraph: {
    type: "website",
    siteName: "RepoGPT",
    title: "RepoGPT — Talk to your codebase & docs",
    description:
      "Source-grounded Q&A for GitHub repos and PDF/DOCX/TXT/MD docs with server-verified citations, mind maps, and architecture diagrams.",
    url: "/",
  },
  twitter: {
    card: "summary_large_image",
    title: "RepoGPT — Talk to your codebase & docs",
    description:
      "Source-grounded Q&A for GitHub repos and PDF/DOCX/TXT/MD docs with server-verified citations.",
  },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className="dark">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Geist:wght@100..900&family=JetBrains+Mono:wght@100..900&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="antialiased">{children}</body>
    </html>
  );
}
