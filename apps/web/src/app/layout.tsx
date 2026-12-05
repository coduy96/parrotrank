import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { DataFastScript } from "@/components/datafast-script";
import { escapeJsonLd } from "@/lib/url-safety";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const APP_URL = (
  process.env.NEXT_PUBLIC_APP_URL ?? "https://parrotrank.com"
).replace(/\/+$/, "");

export const viewport: Viewport = {
  themeColor: "#09090B",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  metadataBase: new URL(APP_URL),
  applicationName: "ParrotRank",
  title: {
    default: "ParrotRank — Open-Source Agentic AI Search & SEO Engine",
    template: "%s | ParrotRank",
  },
  description:
    "Track ChatGPT, Perplexity, Claude & Google AI Overview citations daily, uncover off-site citation gaps, serve dynamic /llms.txt, and ship fixes through AI agents.",
  keywords: [
    "ParrotRank",
    "Answer Engine Optimization",
    "AEO",
    "Generative Engine Optimization",
    "GEO",
    "AI Search Visibility",
    "ChatGPT citation tracking",
    "Perplexity SEO",
    "Claude search visibility",
    "Google AI Overviews",
    "llms.txt",
    "AI bot analytics",
    "MCP SEO server",
    "open-source AEO",
  ],
  authors: [{ name: "ParrotRank", url: APP_URL }],
  creator: "ParrotRank",
  publisher: "ParrotRank",
  category: "technology",
  alternates: {
    types: {
      "text/plain": `${APP_URL}/llms.txt`,
    },
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    url: APP_URL,
    siteName: "ParrotRank",
    title: "ParrotRank — Open-Source Agentic AI Search & SEO Engine",
    description:
      "Daily multi-LLM citation monitoring, off-site citation radar, hosted /llms.txt & AI Bot Analytics, plus MCP/CLI/n8n agent execution.",
  },
  twitter: {
    card: "summary_large_image",
    title: "ParrotRank — Open-Source Agentic AI Search & SEO Engine",
    description:
      "Track ChatGPT, Perplexity, Claude & Google AI Overviews daily and let AI agents ship verified AEO fixes via GitHub PRs.",
    creator: "@CoDuy96",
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
      logo: {
        "@type": "ImageObject",
        url: `${APP_URL}/brand/logo-mark.png`,
        width: 512,
        height: 512,
      },
      description:
        "Open-source (AGPLv3), agent-first AI Search Visibility (AEO/GEO) & SEO Growth Engine.",
      sameAs: ["https://github.com/coduy96/parrotrank", "https://x.com/CoDuy96"],
      knowsAbout: [
        "Answer Engine Optimization (AEO)",
        "Generative Engine Optimization (GEO)",
        "AI Search Visibility",
        "llms.txt",
        "Model Context Protocol (MCP)",
        "AI Crawler Analytics",
      ],
    },
    {
      "@type": "WebSite",
      "@id": `${APP_URL}/#website`,
      url: APP_URL,
      name: "ParrotRank",
      description:
        "Open-source, agent-first AI Search Visibility (AEO/GEO) & SEO Growth Engine with free no-signup AEO tools, technical docs, and platform comparisons.",
      inLanguage: "en-US",
      publisher: { "@id": `${APP_URL}/#organization` },
      potentialAction: {
        "@type": "SearchAction",
        target: {
          "@type": "EntryPoint",
          urlTemplate: `${APP_URL}/tools/chatgpt-citation-checker?domain={search_term_string}`,
        },
        "query-input": "required name=search_term_string",
      },
    },
    {
      "@type": "SoftwareApplication",
      "@id": `${APP_URL}/#software`,
      name: "ParrotRank",
      description:
        "Daily multi-LLM citation monitoring across ChatGPT, Perplexity, Claude, and Google AI Overviews, off-site citation gap radar, hosted dynamic /llms.txt with AI bot analytics, and human-approved GitHub PR execution via MCP, CLI, and n8n.",
      applicationCategory: "BusinessApplication",
      applicationSubCategory:
        "AI Search Visibility & Answer Engine Optimization",
      operatingSystem: "Web, Docker, Linux, macOS",
      url: APP_URL,
      license: "https://www.gnu.org/licenses/agpl-3.0.en.html",
      isAccessibleForFree: true,
      publisher: { "@id": `${APP_URL}/#organization` },
      featureList: [
        "Daily Multi-LLM Visibility Monitor (ChatGPT, Perplexity, Claude, Google AI Overviews)",
        "Off-Site Citation Radar (Reddit, GitHub, X, LinkedIn, G2 gap scoring)",
        "6-Point Technical AEO Audit & Hosted Dynamic /llms.txt with @parrotrank/edge Bot Analytics",
        "Brand Memory & Comparison Page Generator with Human-in-the-Loop GitHub Auto-PR",
        "Remote Streamable HTTP MCP (OAuth 2.1 DCR + PKCE S256), npm CLI & n8n Community Node",
      ],
      offers: [
        {
          "@type": "Offer",
          name: "Open-Source Self-Host (AGPLv3)",
          price: "0",
          priceCurrency: "USD",
          availability: "https://schema.org/InStock",
          url: `${APP_URL}/docs/quickstart`,
        },
        {
          "@type": "Offer",
          name: "ParrotRank Cloud Starter",
          price: "39",
          priceCurrency: "USD",
          availability: "https://schema.org/InStock",
          url: `${APP_URL}/pricing`,
        },
        {
          "@type": "Offer",
          name: "ParrotRank Cloud Growth",
          price: "99",
          priceCurrency: "USD",
          availability: "https://schema.org/InStock",
          url: `${APP_URL}/pricing`,
        },
        {
          "@type": "Offer",
          name: "ParrotRank Cloud Agency",
          price: "249",
          priceCurrency: "USD",
          availability: "https://schema.org/InStock",
          url: `${APP_URL}/pricing`,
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
      <body className="min-h-screen bg-canvas font-sans text-ink antialiased selection:bg-primary/25 selection:text-ink">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-ink focus:shadow-lg focus:outline-none"
        >
          Skip to main content
        </a>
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
