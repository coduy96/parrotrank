export interface FreeToolFaq {
  question: string;
  answer: string;
}

export interface FreeToolCheckItem {
  label: string;
  detail: string;
}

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
  quickAnswer: string;
  keywords: string[];
  howItWorks: string[];
  keyChecks: FreeToolCheckItem[];
  faqs: FreeToolFaq[];
  relatedDocSlug: string;
  relatedToolSlugs: Array<
    | "llms-txt-generator"
    | "ai-crawler-checker"
    | "json-ld-aeo-validator"
    | "chatgpt-citation-checker"
    | "comparison-page-outline"
  >;
}

export const FREE_TOOLS: FreeToolDefinition[] = [
  {
    slug: "llms-txt-generator",
    name: "llms.txt Generator",
    tagline:
      "Generate a clean AI-readable /llms.txt file for your site in seconds.",
    description:
      "Produce a standards-compliant /llms.txt summary so ChatGPT, Perplexity, and Claude accurately cite your pricing, docs, and positioning.",
    badge: "No Signup",
    quickAnswer:
      "An /llms.txt file is a root-level Markdown index that tells AI assistants like ChatGPT, Perplexity, and Claude which canonical pages define your product, pricing, and documentation. This free generator builds a clean, specification-ready /llms.txt you can deploy in under a minute.",
    keywords: [
      "llms.txt generator",
      "create llms.txt",
      "AI search optimization",
      "llms.txt specification",
      "AEO tool",
    ],
    howItWorks: [
      "Enter your primary domain, brand name, and an optional one-line positioning statement.",
      "Generate a standards-compliant Markdown /llms.txt linking your homepage, pricing, docs, and comparison pages.",
      "Host the file at https://yourdomain.com/llms.txt or sync it dynamically with @parrotrank/edge.",
    ],
    keyChecks: [
      {
        label: "Canonical Markdown Structure",
        detail:
          "Uses H1 brand header, blockquote summary, and categorized Markdown links for reliable LLM parsing.",
      },
      {
        label: "High-Intent URL Priority",
        detail:
          "Surfaces pricing, documentation, and comparison pages that buyers ask AI search engines about most.",
      },
      {
        label: "Explicit Citation Guidance",
        detail:
          "Directs answer engines back to your canonical domain instead of outdated third-party summaries.",
      },
    ],
    faqs: [
      {
        question: "Where should I host my generated llms.txt file?",
        answer:
          "Serve the file as plain UTF-8 text at the root of your domain (https://yourdomain.com/llms.txt) with Content-Type: text/plain; charset=utf-8. For Next.js or Cloudflare sites, you can also proxy a dynamically updated file using @parrotrank/edge.",
      },
      {
        question: "What is the difference between /llms.txt and /llms-full.txt?",
        answer:
          "/llms.txt is a concise directory of your most important URLs with short descriptions, while /llms-full.txt bundles your complete product, pricing, and documentation text into one Markdown file so agents can ingest full context in a single fetch.",
      },
      {
        question: "Does /llms.txt replace robots.txt or sitemap.xml?",
        answer:
          "No. robots.txt governs crawler permissions, sitemap.xml lists indexable URLs for search engines, and /llms.txt provides curated, high-signal Markdown context specifically optimized for AI retrieval and citation.",
      },
    ],
    relatedDocSlug: "edge",
    relatedToolSlugs: ["ai-crawler-checker", "chatgpt-citation-checker"],
  },
  {
    slug: "ai-crawler-checker",
    name: "AI Crawler robots.txt Checker",
    tagline:
      "Check if your robots.txt accidentally blocks GPTBot, PerplexityBot, or ClaudeBot.",
    description:
      "Inspect your live robots.txt file against all 8 major AI search crawlers and generate an instant allow-list patch.",
    badge: "Live Check",
    quickAnswer:
      "Many websites unintentionally block AI answer engines with wildcard or outdated robots.txt rules. This live checker fetches your public /robots.txt, audits access for GPTBot, OAI-SearchBot, ChatGPT-User, PerplexityBot, ClaudeBot, Claude-Web, Google-Extended, and Applebot-Extended, and flags any accidental blocks.",
    keywords: [
      "AI crawler checker",
      "robots.txt AI bot checker",
      "GPTBot robots.txt",
      "PerplexityBot checker",
      "ClaudeBot access check",
    ],
    howItWorks: [
      "Enter your public domain (for example, parrotrank.com).",
      "ParrotRank fetches your live /robots.txt and evaluates directive precedence for all 8 major AI crawlers.",
      "Review allowed vs. blocked user-agents and copy the exact allow-list patch if any search crawler is blocked.",
    ],
    keyChecks: [
      {
        label: "OpenAI Search & Retrieval Bots",
        detail:
          "Checks GPTBot, OAI-SearchBot, and ChatGPT-User so ChatGPT Search can index and cite your pages.",
      },
      {
        label: "Perplexity & Anthropic Crawlers",
        detail:
          "Verifies PerplexityBot, ClaudeBot, and Claude-Web are not caught by blanket Disallow: / directives.",
      },
      {
        label: "Google & Apple AI Extensions",
        detail:
          "Audits Google-Extended and Applebot-Extended alongside wildcard (*) rules.",
      },
    ],
    faqs: [
      {
        question: "Which AI bots should I allow to appear in ChatGPT and Perplexity?",
        answer:
          "To be cited in AI search answers, allow OAI-SearchBot, ChatGPT-User, PerplexityBot, ClaudeBot, and GPTBot on your public marketing, pricing, comparison, and documentation routes while keeping private app or auth routes disallowed.",
      },
      {
        question: "What happens if my site has no robots.txt file?",
        answer:
          "When no robots.txt exists (HTTP 404), compliant AI crawlers are allowed to crawl public pages by default. Adding an explicit robots.txt with a sitemap reference and clear private-route disallows is still best practice.",
      },
      {
        question: "How can I see which AI bots actually crawl my site?",
        answer:
          "Install @parrotrank/edge (Next.js Middleware or Cloudflare Worker) or the /p.js script to log live GPTBot, OAI-SearchBot, PerplexityBot, and ClaudeBot requests with zero added latency.",
      },
    ],
    relatedDocSlug: "edge",
    relatedToolSlugs: ["llms-txt-generator", "chatgpt-citation-checker"],
  },
  {
    slug: "json-ld-aeo-validator",
    name: "JSON-LD AEO Schema Validator",
    tagline:
      "Validate Organization, SoftwareApplication & FAQPage schemas on any domain.",
    description:
      "Audit structured data embedded in your SSR HTML (or paste raw JSON-LD) to ensure LLMs extract verified entity facts.",
    badge: "Schema Audit",
    quickAnswer:
      "Structured JSON-LD schema gives search engines and LLMs machine-verifiable facts about your brand, pricing, and FAQs directly in server-rendered HTML. This validator inspects a live URL or raw JSON-LD snippet and checks for core AEO types including Organization, SoftwareApplication, Product, WebSite, and FAQPage.",
    keywords: [
      "JSON-LD validator",
      "AEO schema validator",
      "FAQPage JSON-LD checker",
      "SoftwareApplication schema",
      "structured data for AI search",
    ],
    howItWorks: [
      "Enter a live domain to inspect server-rendered HTML, or paste raw HTML / JSON-LD directly.",
      "ParrotRank extracts all application/ld+json blocks (including @graph arrays) and parses every @type.",
      "See which high-signal AEO schemas are present and which recommended entity schemas are missing.",
    ],
    keyChecks: [
      {
        label: "Brand & Entity Identity",
        detail:
          "Verifies Organization and WebSite schema with canonical URL, logo, and entity description.",
      },
      {
        label: "Product & Offer Clarity",
        detail:
          "Checks SoftwareApplication or Product schema so LLMs parse accurate pricing tiers and categories.",
      },
      {
        label: "Answer-Engine Q&A Extraction",
        detail:
          "Detects FAQPage and TechArticle schemas that map directly to buyer prompts and citations.",
      },
    ],
    faqs: [
      {
        question: "Does JSON-LD need to be server-side rendered (SSR) for AI crawlers?",
        answer:
          "Yes. Many AI retrieval bots fetch initial HTML without executing heavy client-side JavaScript. Always emit your <script type=\"application/ld+json\"> blocks during SSR or static generation.",
      },
      {
        question: "Which JSON-LD schemas matter most for AEO and GEO?",
        answer:
          "Start with Organization, WebSite, and SoftwareApplication (or Product) site-wide, then add FAQPage on pricing, tool, and comparison pages, TechArticle on documentation, and BreadcrumbList across nested routes.",
      },
      {
        question: "Can I validate JSON-LD using @graph arrays?",
        answer:
          "Yes. ParrotRank's validator recursively traverses top-level objects, arrays, and @graph containers so multi-entity schema graphs are audited accurately.",
      },
    ],
    relatedDocSlug: "quickstart",
    relatedToolSlugs: ["chatgpt-citation-checker", "comparison-page-outline"],
  },
  {
    slug: "chatgpt-citation-checker",
    name: "ChatGPT & AI Citation Readiness Checker",
    tagline:
      "Score your domain 0–100 on AI Search visibility and uncover critical blockers.",
    description:
      "Run a live multi-point AEO readiness audit plus buyer prompt preview to see why competitors get recommended first.",
    badge: "0-100 Score",
    quickAnswer:
      "This free 0–100 AEO readiness checker runs ParrotRank's 6-point technical audit on your live domain: /llms.txt presence, /llms-full.txt coverage, AI crawler access in robots.txt, SSR JSON-LD schemas, canonical metadata, and comparison page coverage in sitemap.xml — with zero signup required.",
    keywords: [
      "ChatGPT citation checker",
      "AI search readiness score",
      "AEO audit tool",
      "GEO website checker",
      "Perplexity citation checker",
    ],
    howItWorks: [
      "Enter your website domain and optional brand name.",
      "ParrotRank runs 6 live HTTPS technical AEO checks across /llms.txt, /llms-full.txt, /robots.txt, homepage HTML, and /sitemap.xml.",
      "Get an instant 0–100 score, prioritized fix recommendations, and sample buyer prompts to monitor daily.",
    ],
    keyChecks: [
      {
        label: "/llms.txt & /llms-full.txt (35 pts)",
        detail:
          "Confirms machine-readable Markdown summaries exist and return valid plain text (not HTML fallbacks).",
      },
      {
        label: "AI Crawler Access & JSON-LD (40 pts)",
        detail:
          "Verifies major AI bots are allowed in robots.txt and core Organization/Product schemas are embedded in SSR HTML.",
      },
      {
        label: "SSR Canonicals & Comparison Pages (25 pts)",
        detail:
          "Checks title, meta description, canonical tag, and /vs/ or /alternatives/ pages in sitemap.xml.",
      },
    ],
    faqs: [
      {
        question: "How is the 0–100 AI Citation Readiness Score calculated?",
        answer:
          "The score sums 6 weighted technical AEO signals: /llms.txt (25 pts), AI crawler access in robots.txt (20 pts), SSR JSON-LD structured data (20 pts), SSR title/meta/canonical tags (15 pts), /llms-full.txt (10 pts), and comparison/alternative pages in sitemap.xml (10 pts).",
      },
      {
        question: "Does the free scan run live LLM prompts?",
        answer:
          "The instant free scan evaluates live technical AEO readiness and generates tailored buyer prompt suggestions with zero signup. Start a 7-day Cloud trial or self-host with BYOK keys to run automated daily probes across ChatGPT, Perplexity, Claude, and Google AI Overviews.",
      },
      {
        question: "Why do comparison pages count toward the AEO score?",
        answer:
          "High-intent buyer prompts frequently ask AI assistants to compare tools (e.g., 'Brand A vs Brand B' or 'Best alternative to X'). Domains with structured, factual comparison pages earn significantly more direct citations.",
      },
    ],
    relatedDocSlug: "cli",
    relatedToolSlugs: ["ai-crawler-checker", "comparison-page-outline"],
  },
  {
    slug: "comparison-page-outline",
    name: "AEO Comparison Page Outline Generator",
    tagline:
      "Generate a high-citation Brand vs. Competitor MDX blueprint + FAQPage JSON-LD.",
    description:
      "Comparison and alternative pages earn up to 3x more AI citations. Generate a ready-to-publish MDX skeleton instantly.",
    badge: "MDX + JSON-LD",
    quickAnswer:
      "Answer engines frequently cite structured 'Brand vs. Competitor' pages when users evaluate software. This free tool generates an answer-first MDX comparison blueprint complete with a quick verdict, feature matrix table, balanced decision criteria, and matching FAQPage JSON-LD ready for your repo.",
    keywords: [
      "comparison page generator",
      "AEO comparison template",
      "Brand vs Competitor MDX",
      "FAQPage JSON-LD generator",
      "SaaS alternative page SEO",
    ],
    howItWorks: [
      "Enter your domain, brand name, and the competitor you want to compare against.",
      "Generate a structured MDX outline with an answer-first verdict, capability table, and FAQPage JSON-LD.",
      "Copy the blueprint into your docs/marketing repo — or connect ParrotRank's GitHub App to automate PRs via Approval Queue.",
    ],
    keyChecks: [
      {
        label: "Answer-First Quick Verdict",
        detail:
          "Leads with a concise 40–60 word neutral summary that LLMs can quote cleanly in synthesized answers.",
      },
      {
        label: "Structured Feature Matrix",
        detail:
          "Uses semantic Markdown/HTML tables so crawlers map capabilities and pricing accurately across both products.",
      },
      {
        label: "Synchronized FAQPage Schema",
        detail:
          "Pairs visible buyer FAQs with matching FAQPage JSON-LD to maximize snippet and citation eligibility.",
      },
    ],
    faqs: [
      {
        question: "Why do comparison pages perform so well in ChatGPT and Perplexity?",
        answer:
          "Commercial AI search queries are heavily comparative ('X vs Y', 'open-source alternative to X'). Clear comparison tables, transparent pricing rows, and balanced decision criteria give LLMs high-confidence facts to cite.",
      },
      {
        question: "Can ParrotRank generate and open GitHub PRs for comparison pages automatically?",
        answer:
          "Yes. Using Brand Memory, ParrotRank drafts fact-checked comparison MDX pages and pauses them in your Human-in-the-Loop Approval Queue. Once you click Approve, ParrotRank opens a clean GitHub PR via its GitHub App — never auto-merging without review.",
      },
      {
        question: "Where should comparison pages live in my URL structure?",
        answer:
          "Publish them under clean, crawlable paths like /vs/[competitor] or /alternatives/[competitor], include every URL in /sitemap.xml and /llms.txt, and interlink sibling comparison pages.",
      },
    ],
    relatedDocSlug: "mcp",
    relatedToolSlugs: ["json-ld-aeo-validator", "chatgpt-citation-checker"],
  },
];

export const TOOLS_HUB_FAQS: FreeToolFaq[] = [
  {
    question: "Are ParrotRank's AEO tools really free without creating an account?",
    answer:
      "Yes. All 5 tools on /tools run with zero signup or credit card required. You can generate /llms.txt files, inspect robots.txt AI crawler access, validate JSON-LD, score your domain 0–100, and create comparison MDX outlines immediately.",
  },
  {
    question: "What is Answer Engine Optimization (AEO / GEO)?",
    answer:
      "Answer Engine Optimization (AEO) — also called Generative Engine Optimization (GEO) — is the practice of structuring your website, entity metadata, /llms.txt files, comparison content, and off-site citations so ChatGPT, Perplexity, Claude, and Google AI Overviews accurately recommend and cite your brand.",
  },
  {
    question: "How do I automate AEO checks across multiple domains or from AI coding agents?",
    answer:
      "Self-host ParrotRank free under AGPLv3 with Docker Compose or start a 7-day ParrotRank Cloud trial. Both include daily multi-LLM visibility sweeps, the parrotrank npm CLI, Remote OAuth 2.1 MCP (/mcp), and the n8n community node.",
  },
];

export function getFreeTool(slug: string): FreeToolDefinition | undefined {
  return FREE_TOOLS.find((t) => t.slug === slug);
}
