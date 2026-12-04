import { DOC_PAGES } from "@/lib/docs-content";
import { FREE_TOOLS } from "@/lib/free-tools";
import { COMPARISONS } from "@/lib/comparisons";

export function GET() {
  const base = (
    process.env.NEXT_PUBLIC_APP_URL ?? "https://parrotrank.com"
  ).replace(/\/+$/, "");

  const lines = [
    "# ParrotRank Documentation",
    "",
    "> Open-source (AGPLv3), agent-first AI Search Visibility (AEO/GEO) & SEO Growth Engine for ChatGPT, Perplexity, Claude, and Google AI Overviews.",
    "",
    "## Docs Index",
    `- [Documentation Hub](${base}/docs): Categorized index of ParrotRank setup, agent interfaces, edge middleware, n8n, and REST API v1.`,
    ...DOC_PAGES.map(
      (doc) => `- [${doc.title}](${base}/docs/${doc.slug}): ${doc.summary}`
    ),
    "",
    "## Complete Markdown Context",
    `- [Docs Full Markdown Context](${base}/docs/llms-full.txt): All ParrotRank documentation pages concatenated in Markdown.`,
    `- [Site-Wide llms.txt](${base}/llms.txt): Root AI discovery index for ParrotRank.`,
    `- [Site-Wide llms-full.txt](${base}/llms-full.txt): Full product, pricing, tools, comparisons, and docs in one file.`,
    "",
    "## Free AEO Tools",
    ...FREE_TOOLS.map(
      (tool) => `- [${tool.name}](${base}/tools/${tool.slug}): ${tool.tagline}`
    ),
    "",
    "## Platform Comparisons",
    ...COMPARISONS.map(
      (cmp) =>
        `- [ParrotRank vs. ${cmp.competitor}](${base}/vs/${cmp.slug}): ${cmp.summary}`
    ),
  ];

  return new Response(`${lines.join("\n")}\n`, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "all",
      "Cache-Control":
        "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
