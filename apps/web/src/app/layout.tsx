import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { DataFastScript } from "@/components/datafast-script";
import { escapeJsonLd } from "@/lib/url-safety";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const APP_URL = (
  process.env.NEXT_PUBLIC_APP_URL ?? "https://parrotrank.com"
).replace(/\/+$/, "");

export const metadata: Metadata = {
  metadataBase: new URL(APP_URL),
  title: "ParrotRank — Open-Source Agentic AI Search & SEO Engine",
  description:
    "Track ChatGPT, Perplexity, Claude & Google AI Overview citations daily, discover off-site citation gaps, serve dynamic /llms.txt, and ship fixes through AI agents.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    url: APP_URL,
    siteName: "ParrotRank",
    title: "ParrotRank — Open-Source Agentic AI Search & SEO Engine",
    description:
      "Daily multi-LLM citation monitoring, off-site citation radar, hosted /llms.txt & AI Bot Analytics, plus MCP/CLI/n8n agent execution.",
    images: [{ url: "/brand/logo-full.png", alt: "ParrotRank Logo" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "ParrotRank — Open-Source Agentic AI Search & SEO Engine",
    description:
      "Track ChatGPT, Perplexity, Claude & Google AI Overviews daily and let AI agents ship verified AEO fixes via GitHub PRs.",
    images: ["/brand/logo-full.png"],
  },
};

const STRUCTURED_DATA = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${APP_URL}/#organization`,
      name: "ParrotRank",
      url: APP_URL,
      logo: `${APP_URL}/brand/logo-mark.png`,
      description:
        "Open-source, agent-first AI Search Visibility (AEO/GEO) & SEO Growth Engine.",
    },
    {
      "@type": "SoftwareApplication",
      "@id": `${APP_URL}/#software`,
      name: "ParrotRank",
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web, Docker, Linux, macOS",
      url: APP_URL,
      publisher: { "@id": `${APP_URL}/#organization` },
      offers: [
        {
          "@type": "Offer",
          name: "Open-Source Self-Host (AGPLv3)",
          price: "0",
          priceCurrency: "USD",
        },
        {
          "@type": "Offer",
          name: "ParrotRank Cloud Starter",
          price: "39",
          priceCurrency: "USD",
        },
        {
          "@type": "Offer",
          name: "ParrotRank Cloud Growth",
          price: "99",
          priceCurrency: "USD",
        },
        {
          "@type": "Offer",
          name: "ParrotRank Cloud Agency",
          price: "249",
          priceCurrency: "USD",
        },
      ],
    },
  ],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`dark ${geistSans.variable} ${geistMono.variable}`}
    >
      <body className="min-h-screen bg-teal-canvas font-sans text-ivory antialiased selection:bg-lime-core/30 selection:text-lime-bright">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: escapeJsonLd(STRUCTURED_DATA) }}
        />
        <DataFastScript />
        {children}
      </body>
    </html>
  );
}
