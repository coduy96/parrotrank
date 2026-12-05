import type { Metadata } from "next";
import { getParrotRankMode } from "@parrotrank/core/config";
import { MarketingHeader } from "@/components/marketing-header";
import { LandingExperience } from "@/components/marketing/landing-experience";
import type { FaqItem } from "@/components/marketing/faq-accordion";
import { SiteFooter } from "@/components/marketing/site-footer";
import { escapeJsonLd } from "@/lib/url-safety";

export const metadata: Metadata = {
  title: {
    absolute: "ParrotRank — Open-Source Agentic AI Search & SEO Engine",
  },
  description:
    "Track ChatGPT, Perplexity, Claude & Google AI Overview citations daily, uncover off-site citation gaps, serve dynamic /llms.txt, and ship fixes via MCP, CLI & GitHub PRs.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    siteName: "ParrotRank",
    locale: "en_US",
    url: "/",
    title: "ParrotRank — Open-Source Agentic AI Search & SEO Engine",
    description:
      "Track ChatGPT, Perplexity, Claude & Google AI Overview citations daily, uncover off-site citation gaps, serve dynamic /llms.txt, and ship fixes via MCP, CLI & GitHub PRs.",
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: "ParrotRank — Open-Source Agentic AI Search & SEO Engine",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "ParrotRank — Open-Source Agentic AI Search & SEO Engine",
    description:
      "Track ChatGPT, Perplexity, Claude & Google AI Overviews daily and let AI agents ship verified AEO fixes via GitHub PRs.",
    images: ["/twitter-image"],
  },
};

const HOME_FAQS: readonly FaqItem[] = [
  {
    question: "What is ParrotRank and how is it different from traditional SEO tools?",
    answer:
      "ParrotRank is an open-source (AGPLv3), agent-first AI Search Visibility (AEO/GEO) & SEO Growth Engine. Instead of only tracking 10 blue links, it monitors your daily Share-of-Voice across ChatGPT, Perplexity, Claude, and Google AI Overviews, surfaces the exact Reddit/GitHub/X/LinkedIn threads LLMs cite, serves dynamic /llms.txt with real-time AI bot logs, and lets AI agents ship fixes via a human-approved GitHub PR queue.",
  },
  {
    question: "Why upgrade to ParrotRank Cloud instead of running DIY scripts?",
    answer:
      "Managing grounded searches across OpenAI, Perplexity, Anthropic, and SERP providers yourself means juggling four separate API bills, rate limits, crawlers, and Postgres storage. ParrotRank Cloud bundles all four engines, daily SoV history, Off-Site Citation Radar, and managed hosting from $29/mo billed annually — with a 7-day free trial and 20% off month 1 (LAUNCH20).",
  },
  {
    question: "Can I self-host ParrotRank for free instead of using ParrotRank Cloud?",
    answer:
      "Yes. ParrotRank runs in 2 Docker containers (ParrotRank all-in-one + PostgreSQL 16 with native pg-boss jobs, zero Redis required) under AGPLv3 with Bring Your Own API Keys encrypted via AES-256-GCM and zero artificial paywalls.",
  },
  {
    question: "Do AI agents auto-merge or auto-publish changes to my site without approval?",
    answer:
      "Never. When Claude Code, OpenClaw, ChatGPT, or n8n drafts a comparison page or /llms.txt patch via ParrotRank's MCP server or CLI, it enters your Human-in-the-Loop Approval Queue. A human always reviews the diff and clicks Approve before ParrotRank opens a GitHub PR.",
  },
  {
    question: "How does ParrotRank keep API keys out of LLM prompt context?",
    answer:
      "Agents authenticate using either our Remote Streamable HTTP MCP server with OAuth 2.1 Dynamic Client Registration + PKCE S256, or the official npm CLI (`parrotrank auth login`) which stores tokens in `~/.config/parrotrank/credentials.json` with `chmod 600` permissions so raw secrets never enter prompt context.",
  },
];

const HOME_FAQ_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: HOME_FAQS.map((item) => ({
    "@type": "Question",
    name: item.question,
    acceptedAnswer: {
      "@type": "Answer",
      text: item.answer,
    },
  })),
};

export default function HomePage() {
  const mode = getParrotRankMode(process.env.NEXT_PUBLIC_PARROTRANK_MODE);

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: escapeJsonLd(HOME_FAQ_JSON_LD) }}
      />

      <MarketingHeader />

      <main id="main-content">
        <LandingExperience mode={mode} faqs={HOME_FAQS} />
      </main>

      <SiteFooter />
    </div>
  );
}
