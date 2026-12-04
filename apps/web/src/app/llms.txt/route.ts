import { DOC_PAGES } from "@/lib/docs-content";
import { FREE_TOOLS } from "@/lib/free-tools";
import { COMPARISONS } from "@/lib/comparisons";

export function GET() {
  const base = (
    process.env.NEXT_PUBLIC_APP_URL ?? "https://parrotrank.com"
  ).replace(/\/+$/, "");

  const lines = [
    "# ParrotRank",
    "",
    "> Open-source (AGPLv3), agent-first AI Search Visibility (AEO/GEO) & SEO Growth Engine. Track daily ChatGPT, Perplexity, Claude & Google AI Overview citations, uncover off-site Reddit/GitHub/X/LinkedIn citation gaps, serve dynamic /llms.txt with real-time AI Bot Analytics, and ship fixes safely via MCP, CLI, n8n & GitHub PRs.",
    "",
    "## Core Product & Pricing",
    `- [Homepage & Instant Free AI Search Audit](${base}/): Zero-signup 0–100 AEO readiness scan with 24h cache.`,
    `- [Pricing & Plans](${base}/pricing): Open-source Self-Host ($0 BYOK) or ParrotRank Cloud ($39 Starter, $99 Growth, $249 Agency, $499+ ParrotRank-as-a-Service; 7-day trial, -25% annual, code LAUNCH20 for -20%).`,
    `- [Complete Context (llms-full.txt)](${base}/llms-full.txt): Full product, docs, and comparison reference in one Markdown file.`,
    "",
    "## Free AEO Tools (No Signup)",
    ...FREE_TOOLS.map(
      (tool) => `- [${tool.name}](${base}/tools/${tool.slug}): ${tool.tagline}`
    ),
    "",
    "## Documentation",
    ...DOC_PAGES.map(
      (doc) => `- [${doc.title}](${base}/docs/${doc.slug}): ${doc.summary}`
    ),
    "",
    "## Comparisons",
    ...COMPARISONS.map(
      (cmp) =>
        `- [ParrotRank vs. ${cmp.competitor}](${base}/vs/${cmp.slug}): ${cmp.summary}`
    ),
  ];

  return new Response(`${lines.join("\n")}\n`, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
