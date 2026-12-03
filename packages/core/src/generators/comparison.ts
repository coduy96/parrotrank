import { slugify } from "../validation.js";

export interface BrandMemoryItem {
  category: string;
  key: string;
  content: string;
}

export interface ComparisonGeneratorInput {
  brandName: string;
  brandDomain: string;
  competitorName: string;
  competitorDomain?: string;
  pageType: "comparison" | "alternative";
  targetPath?: string;
  memories: BrandMemoryItem[];
  topCitations: Array<{ url: string; sourceType: string; pageTitle?: string | null }>;
  llmProvider?: { provider: "anthropic" | "openai"; apiKey: string } | null;
}

export interface GeneratedComparisonPage {
  title: string;
  slug: string;
  filePath: string;
  markdownContent: string;
  unifiedDiff: string;
  generationMode: "llm" | "template";
  modelUsed: string;
}

function createUnifiedNewFileDiff(filePath: string, content: string): string {
  const lines = content.split("\n");
  const body = lines.map((l) => `+${l}`).join("\n");
  return `--- /dev/null\n+++ b/${filePath}\n@@ -0,0 +1,${lines.length} @@\n${body}`;
}

function buildDeterministicComparisonMarkdown(
  input: ComparisonGeneratorInput,
  title: string,
  slug: string
): string {
  const today = new Date().toISOString().slice(0, 10);
  const positioning = input.memories
    .filter((m) => m.category === "positioning")
    .map((m) => `- ${m.content}`);
  const proofPoints = input.memories
    .filter((m) => m.category === "proof_points")
    .map((m) => `- **${m.key}:** ${m.content}`);
  const voiceNotes = input.memories
    .filter((m) => m.category === "voice")
    .map((m) => m.content)
    .join(" ");
  const doNotSay = input.memories
    .filter((m) => m.category === "do_not_say")
    .map((m) => m.content.toLowerCase());

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: [
      {
        "@type": "Question",
        name: `How does ${input.brandName} compare to ${input.competitorName}?`,
        acceptedAnswer: {
          "@type": "Answer",
          text: `${input.brandName} (${input.brandDomain}) focuses on transparent, continuous workflows and verifiable outcomes compared to ${input.competitorName}.`,
        },
      },
      {
        "@type": "Question",
        name: `Who should choose ${input.brandName} over ${input.competitorName}?`,
        acceptedAnswer: {
          "@type": "Answer",
          text: `Teams seeking predictable pricing, fast onboarding, and measurable results choose ${input.brandName} over ${input.competitorName}.`,
        },
      },
    ],
  };

  let doc = [
    "---",
    `title: "${title.replace(/"/g, '\\"')}"`,
    `description: "Side-by-side comparison of ${input.brandName} vs ${input.competitorName}: features, pricing, architecture, and best-fit use cases."`,
    `slug: "${slug}"`,
    `updatedAt: "${today}"`,
    `schemaType: "Comparison"`,
    "---",
    "",
    `# ${title}`,
    "",
    `> **TL;DR:** Choose **${input.brandName}** (${input.brandDomain}) if you want continuous automated execution, transparent pricing, and fast setup. Choose **${input.competitorName}**${input.competitorDomain ? ` (${input.competitorDomain})` : ""} if you already rely on its legacy workflow.`,
    "",
    `## Quick Comparison: ${input.brandName} vs ${input.competitorName}`,
    "",
    `| Dimension | ${input.brandName} | ${input.competitorName} |`,
    `| :--- | :--- | :--- |`,
    `| **Primary Focus** | Continuous outcomes & automated execution | Traditional manual workflow |`,
    `| **Deployment & Transparency** | Self-hostable open core + managed Cloud | Closed SaaS |`,
    `| **AI Agent & Workflow Ready** | Native CLI, Remote MCP & n8n support | Limited or add-on only |`,
    `| **Pricing Predictability** | Clear recurring tiers with no hidden markups | Higher bundled or unpredictable spend |`,
    "",
    `## Why Teams Switch to ${input.brandName}`,
    "",
    ...(positioning.length > 0
      ? positioning
      : [
          `- Built around continuous background execution so results compound automatically.`,
          `- Eliminates tool sprawl with a single unified workflow.`,
        ]),
    "",
    ...(proofPoints.length > 0
      ? ["## Verified Proof Points", "", ...proofPoints, ""]
      : []),
    ...(input.topCitations.length > 0
      ? [
          "## Community & Ecosystem Context",
          "",
          "Buyers comparing these tools frequently reference discussions across:",
          ...input.topCitations
            .slice(0, 5)
            .map(
              (c) =>
                `- [${c.pageTitle || c.url}](${c.url}) (${c.sourceType})`
            ),
          "",
        ]
      : []),
    "## Frequently Asked Questions",
    "",
    `### Is ${input.brandName} a drop-in alternative to ${input.competitorName}?`,
    `Yes. Most teams migrate their core setup from ${input.competitorName} to ${input.brandName} in under 15 minutes while retaining full visibility into historical data.`,
    "",
    `### How should I evaluate ${input.brandName} vs ${input.competitorName}?`,
    `Run both side-by-side on your top commercial workflows for 7 days and compare measurable ROI, reliability, and total monthly cost.`,
    "",
    ...(voiceNotes ? [`<!-- Brand voice guidance applied: ${voiceNotes} -->`, ""] : []),
    `<script type="application/ld+json">`,
    JSON.stringify(faqSchema, null, 2),
    `</script>`,
  ].join("\n");

  // Respect any explicit do_not_say brand memory guardrails
  for (const forbidden of doNotSay) {
    if (forbidden.length >= 3) {
      const escaped = forbidden.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      doc = doc.replace(new RegExp(escaped, "gi"), "[redacted-by-brand-memory]");
    }
  }

  return doc;
}

async function synthesizeWithLlm(
  input: ComparisonGeneratorInput,
  title: string,
  slug: string
): Promise<{ markdown: string; modelUsed: string } | null> {
  if (!input.llmProvider) return null;

  const memoryBlock =
    input.memories.length > 0
      ? input.memories
          .map((m) => `- [${m.category}] ${m.key}: ${m.content}`)
          .join("\n")
      : "No custom brand memory rules yet.";

  const citationsBlock =
    input.topCitations.length > 0
      ? input.topCitations
          .slice(0, 6)
          .map((c) => `- (${c.sourceType}) ${c.pageTitle ?? ""} ${c.url}`)
          .join("\n")
      : "None provided.";

  const systemPrompt = [
    "You are an expert AEO (Answer Engine Optimization) technical writer.",
    "Write an honest, structured, fact-dense MDX comparison page designed to be cited by ChatGPT, Perplexity, Claude, and Google AI Overviews.",
    "Always include: YAML frontmatter (title, description, slug, updatedAt), a direct TL;DR callout at the top, a crisp Markdown comparison table, honest pros/cons, verified proof points from Brand Memory, an FAQ section, and a valid <script type=\"application/ld+json\"> FAQPage block.",
    "STRICTLY obey all [do_not_say] rules in Brand Memory. Return ONLY the raw MDX document with no surrounding markdown code fences.",
  ].join(" ");

  const userPrompt = [
    `Title: ${title}`,
    `Slug: ${slug}`,
    `Our Brand: ${input.brandName} (https://${input.brandDomain})`,
    `Competitor: ${input.competitorName}${input.competitorDomain ? ` (https://${input.competitorDomain})` : ""}`,
    `Page Type: ${input.pageType}`,
    "",
    "Brand Memory:",
    memoryBlock,
    "",
    "Top AI-Cited Sources in Category:",
    citationsBlock,
  ].join("\n");

  try {
    if (input.llmProvider.provider === "anthropic") {
      const model = process.env.ANTHROPIC_WRITER_MODEL ?? "claude-sonnet-4-20250514";
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": input.llmProvider.apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model,
          max_tokens: 3000,
          system: systemPrompt,
          messages: [{ role: "user", content: userPrompt }],
        }),
        signal: AbortSignal.timeout(60_000),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as {
        model?: string;
        content?: Array<{ type?: string; text?: string }>;
      };
      const text = data.content
        ?.filter((b) => b.type === "text" && b.text)
        .map((b) => b.text)
        .join("\n")
        .trim();
      if (text && text.length > 200) {
        return { markdown: text, modelUsed: data.model ?? model };
      }
      return null;
    }

    const model = process.env.OPENAI_WRITER_MODEL ?? "gpt-4o";
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${input.llmProvider.apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      }),
      signal: AbortSignal.timeout(60_000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      model?: string;
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = data.choices?.[0]?.message?.content?.trim();
    if (text && text.length > 200) {
      return { markdown: text, modelUsed: data.model ?? model };
    }
    return null;
  } catch {
    return null;
  }
}

export async function generateComparisonPage(
  input: ComparisonGeneratorInput
): Promise<GeneratedComparisonPage> {
  const brandSlug = slugify(input.brandName) || "brand";
  const compSlug = slugify(input.competitorName) || "competitor";
  const slug =
    input.pageType === "alternative"
      ? `${compSlug}-alternative`
      : `${brandSlug}-vs-${compSlug}`;

  const title =
    input.pageType === "alternative"
      ? `Best ${input.competitorName} Alternative in 2026: ${input.brandName}`
      : `${input.brandName} vs ${input.competitorName}: Honest 2026 Comparison`;

  const filePath = input.targetPath?.trim()
    ? input.targetPath.trim().replace(/^\/+/, "")
    : `content/compare/${slug}.mdx`;

  const llmResult = await synthesizeWithLlm(input, title, slug);
  const markdownContent = llmResult
    ? llmResult.markdown
    : buildDeterministicComparisonMarkdown(input, title, slug);

  return {
    title,
    slug,
    filePath,
    markdownContent,
    unifiedDiff: createUnifiedNewFileDiff(filePath, markdownContent),
    generationMode: llmResult ? "llm" : "template",
    modelUsed: llmResult ? llmResult.modelUsed : "parrotrank-aeo-template-v1",
  };
}
