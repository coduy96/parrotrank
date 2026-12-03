export interface FreeToolDefinition {
  slug:
    | "llms-txt-generator"
    | "ai-crawler-checker"
    | "json-ld-aeo-validator"
    | "chatgpt-citation-checker"
    | "comparison-page-outline";
  name: string;
  tagline: string;
  description: string;
  badge: string;
}

export const FREE_TOOLS: FreeToolDefinition[] = [
  {
    slug: "llms-txt-generator",
    name: "llms.txt Generator",
    tagline: "Generate a clean AI-readable /llms.txt file for your site in seconds.",
    description:
      "Produce a standards-compliant /llms.txt summary so ChatGPT, Perplexity, and Claude accurately cite your pricing, docs, and positioning.",
    badge: "No Signup",
  },
  {
    slug: "ai-crawler-checker",
    name: "AI Crawler robots.txt Checker",
    tagline: "Check if your robots.txt accidentally blocks GPTBot, PerplexityBot, or ClaudeBot.",
    description:
      "Inspect your live robots.txt file against all 8 major AI search crawlers and generate an instant allow-list patch.",
    badge: "Live Check",
  },
  {
    slug: "json-ld-aeo-validator",
    name: "JSON-LD AEO Schema Validator",
    tagline: "Validate Organization, SoftwareApplication & FAQPage schemas on any domain.",
    description:
      "Audit structured data embedded in your SSR HTML (or paste raw JSON-LD) to ensure LLMs extract verified entity facts.",
    badge: "Schema Audit",
  },
  {
    slug: "chatgpt-citation-checker",
    name: "ChatGPT & AI Citation Readiness Checker",
    tagline: "Score your domain 0–100 on AI Search visibility and uncover critical blockers.",
    description:
      "Run a live multi-point AEO readiness audit plus buyer prompt preview to see why competitors get recommended first.",
    badge: "0-100 Score",
  },
  {
    slug: "comparison-page-outline",
    name: "AEO Comparison Page Outline Generator",
    tagline: "Generate a high-citation Brand vs. Competitor MDX blueprint + FAQPage JSON-LD.",
    description:
      "Comparison and alternative pages earn up to 3x more AI citations. Generate a ready-to-publish MDX skeleton instantly.",
    badge: "MDX + JSON-LD",
  },
];

export function getFreeTool(slug: string): FreeToolDefinition | undefined {
  return FREE_TOOLS.find((t) => t.slug === slug);
}
