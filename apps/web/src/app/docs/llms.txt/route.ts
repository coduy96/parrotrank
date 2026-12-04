import { DOC_PAGES } from "@/lib/docs-content";

export function GET() {
  const base = (
    process.env.NEXT_PUBLIC_APP_URL ?? "https://parrotrank.com"
  ).replace(/\/+$/, "");

  const lines = [
    "# ParrotRank Documentation",
    "",
    "> Open-source, agent-first AI Search Visibility & SEO Growth Engine (ChatGPT, Perplexity, Claude, Google AI Overviews).",
    "",
    "## Docs Index",
    ...DOC_PAGES.map(
      (doc) => `- [${doc.title}](${base}/docs/${doc.slug}): ${doc.summary}`
    ),
    "",
    "## Complete Documentation",
    `- [Full Markdown Context](${base}/docs/llms-full.txt)`,
    "",
    "## Free AEO Tools",
    `- [llms.txt Generator](${base}/tools/llms-txt-generator)`,
    `- [AI Crawler Checker](${base}/tools/ai-crawler-checker)`,
    `- [JSON-LD AEO Validator](${base}/tools/json-ld-aeo-validator)`,
    `- [ChatGPT Citation Checker](${base}/tools/chatgpt-citation-checker)`,
    `- [Comparison Page Outline Generator](${base}/tools/comparison-page-outline)`,
  ];

  return new Response(`${lines.join("\n")}\n`, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
