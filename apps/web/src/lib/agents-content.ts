export type AgentConnectionMethod = "mcp" | "cli" | "n8n";

export type AgentCategory =
  | "chat_remote"
  | "coding_ide"
  | "personal_cli"
  | "automation_ci";

export interface AgentCategoryMeta {
  id: AgentCategory;
  title: string;
  description: string;
}

export interface AgentSetupStep {
  title: string;
  description: string;
  command?: string;
}

export interface AgentExamplePrompt {
  title: string;
  prompt: string;
  toolsUsed: string;
}

export interface AgentIntegrationSpec {
  slug: string;
  name: string;
  category: AgentCategory;
  featuredInNav?: boolean;
  badge: string;
  shortDescription: string;
  headline: string;
  summary: string;
  quickAnswer: string;
  updatedAt: string;
  keywords: string[];
  connectionMethod: AgentConnectionMethod;
  docsHref: "/docs/mcp" | "/docs/cli" | "/docs/n8n";
  docsLabel: string;
  setupTitle: string;
  setupFilename: string;
  setupSnippet: string;
  setupSteps: AgentSetupStep[];
  examplePrompts: AgentExamplePrompt[];
  safetyNote: string;
}

export const AGENT_CATEGORIES: AgentCategoryMeta[] = [
  {
    id: "chat_remote",
    title: "Chat & Cloud Agents",
    description:
      "Connect hosted chat and cloud reasoning agents directly to ParrotRank via Remote Streamable HTTP MCP and OAuth 2.1 DCR + PKCE S256.",
  },
  {
    id: "coding_ide",
    title: "Coding IDEs & Extensions",
    description:
      "Wire AI code editors to ParrotRank's 8 MCP tools and pair with parrotrank audit apply-local --dry-run to ship /llms.txt and JSON-LD patches.",
  },
  {
    id: "personal_cli",
    title: "Personal & Terminal Agents",
    description:
      "Run deterministic --json AEO workflows with skills/parrotrank/SKILL.md and chmod 600 OAuth credentials so raw keys never enter prompt context.",
  },
  {
    id: "automation_ci",
    title: "Automation & CI/CD",
    description:
      "Trigger Slack/Telegram citation gap alerts via n8n-nodes-parrotrank or run scheduled AEO audits inside GitHub Actions pipelines.",
  },
];

export const AGENT_INTEGRATIONS: AgentIntegrationSpec[] = [
  // 1. Chat & Cloud Agents
  {
    slug: "claude",
    name: "Claude Desktop & Cowork",
    category: "chat_remote",
    featuredInNav: true,
    badge: "Remote MCP Connector",
    shortDescription:
      "Native Claude Connectors, Cowork remote MCP, and claude_desktop_config.json bridge.",
    headline:
      "ParrotRank for Claude Desktop & Cowork: Remote MCP & Connectors",
    summary:
      "Connect Claude Desktop and Cowork to ParrotRank via Custom Connectors (https://api.parrotrank.com/mcp) with OAuth 2.1 DCR + PKCE S256 or claude_desktop_config.json via mcp-remote.",
    quickAnswer:
      "Add https://api.parrotrank.com/mcp as a Custom Connector in Claude Desktop or Cowork to authenticate automatically with OAuth 2.1 DCR + PKCE S256, or configure mcp-remote inside claude_desktop_config.json to access all 8 ParrotRank AEO tools without putting API keys into chats.",
    updatedAt: "2026-12-05",
    keywords: [
      "Claude Desktop MCP SEO",
      "Claude Cowork ParrotRank",
      "claude_desktop_config.json MCP",
      "Claude Custom Connector AEO",
      "OAuth 2.1 MCP Claude",
    ],
    connectionMethod: "mcp",
    docsHref: "/docs/mcp",
    docsLabel: "Read Remote MCP Docs",
    setupTitle: "Connect Claude Desktop or Cowork to ParrotRank",
    setupFilename: "claude_desktop_config.json",
    setupSnippet: `{
  "mcpServers": {
    "parrotrank": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "https://api.parrotrank.com/mcp"]
    }
  }
}

# Or add directly as a Native Remote Connector in Claude Settings / Cowork:
# Server URL: https://api.parrotrank.com/mcp (OAuth 2.1 DCR + PKCE S256)`,
    setupSteps: [
      {
        title: "Add Remote Connector or update claude_desktop_config.json",
        description:
          "On Claude Connectors or Cowork, paste https://api.parrotrank.com/mcp directly. For local stdio bridge in Claude Desktop, add mcp-remote to claude_desktop_config.json.",
      },
      {
        title: "Approve workspace access on /oauth/consent",
        description:
          "Claude discovers /.well-known/oauth-protected-resource, registers dynamically via POST /oauth/register, and asks you to authorize read, write, and mcp scopes.",
      },
      {
        title: "Query all 8 ParrotRank MCP tools",
        description:
          "Ask Claude Desktop or Cowork to check 30-day Share-of-Voice, rank Reddit and GitHub citation gaps, or queue comparison MDX pages in your Approval Queue.",
      },
    ],
    examplePrompts: [
      {
        title: "Executive Multi-LLM Visibility Digest",
        prompt:
          "Call list_projects and get_visibility_report (days: 30) on our flagship domain, then summarize our mention rate, citation rate, and top competitor wins across ChatGPT, Perplexity, Claude, and Google AI Overviews.",
        toolsUsed: "list_projects · get_visibility_report",
      },
      {
        title: "Find High-Score Reddit & GitHub Gaps",
        prompt:
          "Run get_offsite_citation_gaps for our project with minScore 70 and rank the highest-leverage Reddit threads and GitHub lists citing competitors instead of us.",
        toolsUsed: "get_offsite_citation_gaps",
      },
      {
        title: "Update Brand Memory & Draft Comparison Page",
        prompt:
          "Check manage_brand_memory for existing rules, save our open-source AGPLv3 proof point, queue a Profound comparison page via generate_comparison_page, and verify it appears in review_action_queue.",
        toolsUsed:
          "manage_brand_memory · generate_comparison_page · review_action_queue",
      },
    ],
    safetyNote:
      "Claude Desktop and Cowork authenticate through OAuth 2.1 Dynamic Client Registration + PKCE S256 scoped to a single workspace, keeping provider keys off-prompt. review_action_queue blocks AI self-approval via MCP so GitHub PRs only open after human sign-off in /app.",
  },
  {
    slug: "chatgpt",
    name: "ChatGPT",
    category: "chat_remote",
    featuredInNav: true,
    badge: "OAuth 2.1 Connector",
    shortDescription:
      "Native Remote MCP Connector powered by RFC 7591 Dynamic Client Registration.",
    headline: "ParrotRank for ChatGPT: OAuth 2.1 Remote MCP Connector",
    summary:
      "Connect ChatGPT Connectors directly to ParrotRank's Streamable HTTP MCP server using RFC 9728 / RFC 8414 discovery and OAuth 2.1 Dynamic Client Registration with zero manual token pasting.",
    quickAnswer:
      "ChatGPT connects natively to ParrotRank's Streamable HTTP MCP server at https://api.parrotrank.com/mcp. ChatGPT automatically completes RFC 9728 Protected Resource discovery, RFC 7591 Dynamic Client Registration (POST /oauth/register), and OAuth 2.1 PKCE S256 consent on /oauth/consent to query all 8 AEO tools safely.",
    updatedAt: "2026-12-05",
    keywords: [
      "ChatGPT MCP Connector",
      "ParrotRank ChatGPT",
      "OAuth 2.1 DCR MCP",
      "ChatGPT SEO connector",
      "AI search analytics ChatGPT",
    ],
    connectionMethod: "mcp",
    docsHref: "/docs/mcp",
    docsLabel: "Read OAuth 2.1 MCP Docs",
    setupTitle: "Connect ChatGPT via OAuth 2.1 Dynamic Client Registration",
    setupFilename: "chatgpt-mcp-connector.txt",
    setupSnippet: `MCP Endpoint: https://api.parrotrank.com/mcp
Transport: Streamable HTTP (protocol 2025-03-26)
OAuth Discovery (RFC 9728): https://api.parrotrank.com/.well-known/oauth-protected-resource
Auth Server Metadata (RFC 8414): https://api.parrotrank.com/.well-known/oauth-authorization-server
Registration (RFC 7591): POST https://api.parrotrank.com/oauth/register
Scopes: read write mcp`,
    setupSteps: [
      {
        title: "Add a custom MCP Connector in ChatGPT",
        description:
          "Enter https://api.parrotrank.com/mcp as your Remote MCP server URL. ChatGPT uses Streamable HTTP (2025-03-26) with zero local proxy required.",
      },
      {
        title: "Automatic OAuth 2.1 DCR & PKCE handshake",
        description:
          "ParrotRank returns WWW-Authenticate pointing to /.well-known/oauth-protected-resource so ChatGPT registers dynamically at POST /oauth/register and opens /oauth/consent.",
      },
      {
        title: "Select workspace & grant scoped tools",
        description:
          "Sign in with Google or GitHub, pick your target workspace, and approve read, write, and mcp scopes to unlock all 8 ParrotRank MCP tools inside ChatGPT.",
      },
    ],
    examplePrompts: [
      {
        title: "30-Day Multi-LLM Visibility Executive Report",
        prompt:
          "Call list_projects and get_visibility_report (days: 30) on our primary domain, then break down mention rate vs. citation rate across ChatGPT, Perplexity, Claude, and Google AI Overviews.",
        toolsUsed: "list_projects · get_visibility_report",
      },
      {
        title: "Prioritized Reddit & G2 Citation Opportunities",
        prompt:
          "Run get_offsite_citation_gaps with minScore 70 and group the top Reddit threads and review_site pages where competitors are cited without us.",
        toolsUsed: "get_offsite_citation_gaps",
      },
      {
        title: "Queue an Alternative Page for Human Approval",
        prompt:
          "Check manage_brand_memory for our positioning rules, queue an alternative page against Profound via generate_comparison_page, and confirm it is waiting in review_action_queue.",
        toolsUsed:
          "manage_brand_memory · generate_comparison_page · review_action_queue",
      },
    ],
    safetyNote:
      "ChatGPT never sees raw API keys or BYOK LLM secrets. OAuth 2.1 DCR + PKCE S256 binds tokens to a single chosen workspace, and review_action_queue enforces Human-in-the-Loop policy by blocking AI self-approval — every GitHub PR requires a human click in /app.",
  },
  {
    slug: "manus",
    name: "Manus",
    category: "chat_remote",
    featuredInNav: false,
    badge: "Remote MCP Connector",
    shortDescription:
      "Autonomous cloud agent workflows connected over Streamable HTTP MCP & OAuth 2.1.",
    headline: "ParrotRank for Manus: Autonomous AEO Research & Content Queuing",
    summary:
      "Connect Manus to ParrotRank's Streamable HTTP MCP server (/mcp) using OAuth 2.1 Dynamic Client Registration so Manus can audit domains, research citation gaps, and queue fact-checked comparison drafts.",
    quickAnswer:
      "Add https://api.parrotrank.com/mcp inside Manus MCP Connectors to grant OAuth 2.1 PKCE S256 access to ParrotRank's 8 MCP tools. Manus can inspect live Share-of-Voice reports, prioritize off-site Reddit and G2 citation gaps, and stage comparison MDX pages in the Human-in-the-Loop Approval Queue.",
    updatedAt: "2026-12-05",
    keywords: [
      "Manus MCP connector",
      "ParrotRank Manus",
      "Manus AI SEO",
      "Streamable HTTP MCP agent",
      "AEO research automation",
    ],
    connectionMethod: "mcp",
    docsHref: "/docs/mcp",
    docsLabel: "Read Remote MCP Docs",
    setupTitle: "Connect Manus to ParrotRank Streamable HTTP MCP",
    setupFilename: "manus-mcp-connector.txt",
    setupSnippet: `MCP Server URL: https://api.parrotrank.com/mcp
Protocol: Streamable HTTP (2025-03-26)
OAuth Discovery: https://api.parrotrank.com/.well-known/oauth-protected-resource
Dynamic Client Registration: POST https://api.parrotrank.com/oauth/register
Scopes: read write mcp`,
    setupSteps: [
      {
        title: "Add ParrotRank MCP inside Manus",
        description:
          "Register https://api.parrotrank.com/mcp as a custom Streamable HTTP MCP integration in your Manus workspace.",
      },
      {
        title: "Complete OAuth 2.1 PKCE consent",
        description:
          "Sign in via Google or GitHub on /oauth/consent and choose the target ParrotRank workspace for scoped read, write, and mcp permissions.",
      },
      {
        title: "Run end-to-end AEO research tasks",
        description:
          "Combine run_technical_aeo_audit, get_offsite_citation_gaps, and generate_comparison_page while keeping human sign-off on every PR.",
      },
    ],
    examplePrompts: [
      {
        title: "Full Competitive AEO Gap Dossier",
        prompt:
          "Run get_visibility_report (days: 30) and get_offsite_citation_gaps (minScore: 65) for our project, then compile a prioritized outreach and content roadmap.",
        toolsUsed: "get_visibility_report · get_offsite_citation_gaps",
      },
      {
        title: "Technical Readiness Check & Sweep Trigger",
        prompt:
          "Call run_technical_aeo_audit on our main domain, list every failing check, and queue a fresh multi-LLM sweep using run_visibility_check.",
        toolsUsed: "run_technical_aeo_audit · run_visibility_check",
      },
      {
        title: "Queue Brand-Compliant Comparison Draft",
        prompt:
          "Load manage_brand_memory rules, queue an alternative page for Peec AI with generate_comparison_page, and return the pending item summary from review_action_queue.",
        toolsUsed:
          "manage_brand_memory · generate_comparison_page · review_action_queue",
      },
    ],
    safetyNote:
      "Manus operates strictly within OAuth 2.1 DCR + PKCE S256 token boundaries without access to raw provider keys. Every drafted comparison page stops in pending_approval inside /app and cannot be approved over MCP.",
  },
  {
    slug: "perplexity",
    name: "Perplexity Computer",
    category: "chat_remote",
    featuredInNav: false,
    badge: "Remote MCP Connector",
    shortDescription:
      "Cross-check Perplexity Sonar visibility & off-site citation gaps over Remote MCP.",
    headline:
      "ParrotRank for Perplexity Computer: Citation Telemetry & Gap Radar",
    summary:
      "Connect Perplexity Computer to ParrotRank at https://api.parrotrank.com/mcp via OAuth 2.1 DCR + PKCE S256 to analyze Sonar vs. ChatGPT/Claude citations and queue AEO remediation.",
    quickAnswer:
      "Register https://api.parrotrank.com/mcp in Perplexity Computer MCP Connectors (OAuth 2.1 DCR + PKCE S256) to inspect multi-engine Share-of-Voice history, uncover Reddit, GitHub, and G2 threads driving Perplexity Sonar citations, and stage comparison page PRs for human review.",
    updatedAt: "2026-12-05",
    keywords: [
      "Perplexity Computer MCP",
      "ParrotRank Perplexity",
      "Perplexity Sonar visibility",
      "AEO citation gap MCP",
      "Perplexity SEO automation",
    ],
    connectionMethod: "mcp",
    docsHref: "/docs/mcp",
    docsLabel: "Read Remote MCP Docs",
    setupTitle: "Connect Perplexity Computer via Remote MCP",
    setupFilename: "perplexity-mcp-connector.txt",
    setupSnippet: `MCP Endpoint: https://api.parrotrank.com/mcp
Transport: Streamable HTTP (2025-03-26)
OAuth Discovery: https://api.parrotrank.com/.well-known/oauth-protected-resource
Registration: POST https://api.parrotrank.com/oauth/register
Scopes: read write mcp`,
    setupSteps: [
      {
        title: "Configure Remote MCP URL",
        description:
          "Point Perplexity Computer's MCP connector at https://api.parrotrank.com/mcp using Streamable HTTP transport.",
      },
      {
        title: "Authorize workspace via OAuth 2.1 PKCE",
        description:
          "Complete RFC 7591 Dynamic Client Registration and approve scoped access on /oauth/consent using your browser session.",
      },
      {
        title: "Cross-check Sonar citations & off-site sources",
        description:
          "Query get_visibility_report and get_offsite_citation_gaps to compare Perplexity Sonar answers against ChatGPT, Claude, and Google AI Overviews.",
      },
    ],
    examplePrompts: [
      {
        title: "Compare Perplexity Sonar vs. ChatGPT & Claude",
        prompt:
          "Use list_projects and get_visibility_report (days: 30) to compare how often our brand is cited on Perplexity vs. ChatGPT, Claude, and Google AI Overviews.",
        toolsUsed: "list_projects · get_visibility_report",
      },
      {
        title: "Extract High-Authority Sources Cited by Sonar",
        prompt:
          "Call get_offsite_citation_gaps (minScore: 65) and highlight the Reddit discussions, YouTube videos, and review sites competitors win in Sonar citations.",
        toolsUsed: "get_offsite_citation_gaps",
      },
      {
        title: "Audit Technical Crawler Readiness & Draft Page",
        prompt:
          "Run run_technical_aeo_audit to verify PerplexityBot is allowed in robots.txt and /llms.txt is live, then queue an Otterly.AI comparison draft via generate_comparison_page.",
        toolsUsed: "run_technical_aeo_audit · generate_comparison_page",
      },
    ],
    safetyNote:
      "OAuth 2.1 DCR + PKCE S256 restricts Perplexity Computer to your selected workspace scopes without exposing API keys. All generated comparison pages pause in pending_approval and require human approval in /app before opening a GitHub PR.",
  },

  // 2. Coding IDEs & Extensions
  {
    slug: "claude-code",
    name: "Claude Code",
    category: "coding_ide",
    featuredInNav: true,
    badge: "Remote MCP + CLI",
    shortDescription:
      "Streamable HTTP MCP (OAuth 2.1 PKCE) plus local AEO patches via parrotrank CLI.",
    headline: "ParrotRank for Claude Code: Remote MCP & CLI AEO Automation",
    summary:
      "Connect Claude Code to ParrotRank over Streamable HTTP MCP (/mcp) with OAuth 2.1 DCR + PKCE S256 or the parrotrank npm CLI to audit AI visibility, surface Reddit/GitHub gaps, and queue comparison page PRs.",
    quickAnswer:
      "Connect Claude Code to ParrotRank in one command using claude mcp add --transport http parrotrank https://api.parrotrank.com/mcp with OAuth 2.1 Dynamic Client Registration + PKCE S256, or install parrotrank globally with skills/parrotrank/SKILL.md to preview and apply local /llms.txt and JSON-LD patches without putting API keys into prompt context.",
    updatedAt: "2026-12-05",
    keywords: [
      "Claude Code MCP SEO",
      "ParrotRank Claude Code",
      "Streamable HTTP MCP AEO",
      "claude mcp add parrotrank",
      "AI search visibility Claude Code",
    ],
    connectionMethod: "mcp",
    docsHref: "/docs/mcp",
    docsLabel: "Read Remote MCP Docs",
    setupTitle: "Connect Claude Code in 60 seconds",
    setupFilename: "claude-code-setup.sh",
    setupSnippet: `# 1. Add ParrotRank Remote Streamable HTTP MCP (OAuth 2.1 DCR + PKCE S256)
claude mcp add --transport http parrotrank https://api.parrotrank.com/mcp

# 2. Optional: Install official CLI & SKILL.md for local repo patches
npm install -g parrotrank && parrotrank auth login`,
    setupSteps: [
      {
        title: "Register ParrotRank Remote MCP",
        description:
          "Add the Streamable HTTP MCP endpoint (2025-03-26) so Claude Code discovers OAuth 2.1 metadata automatically via /.well-known/oauth-protected-resource and POST /oauth/register.",
        command:
          "claude mcp add --transport http parrotrank https://api.parrotrank.com/mcp",
      },
      {
        title: "Authorize once via OAuth 2.1 PKCE S256",
        description:
          "Approve scoped access (read, write, mcp) on /oauth/consent in your browser. Zero static tokens or raw LLM provider keys ever enter Claude Code context.",
      },
      {
        title: "Enable local repo patches with CLI + SKILL.md",
        description:
          "Install parrotrank and load skills/parrotrank/SKILL.md so Claude Code can preview unified diffs locally before editing your repository.",
        command:
          "npm install -g parrotrank && parrotrank auth login && parrotrank audit apply-local --project <slug> --target . --dry-run --json",
      },
    ],
    examplePrompts: [
      {
        title: "Daily AI Share-of-Voice & Competitor Briefing",
        prompt:
          "List my ParrotRank projects with list_projects, then run get_visibility_report for our main domain over the last 30 days and tell me which engines cite competitors ahead of us.",
        toolsUsed: "list_projects · get_visibility_report",
      },
      {
        title: "Audit Technical AEO & Preview Local Repo Patches",
        prompt:
          "Run run_technical_aeo_audit on our production domain, explain any missing /llms.txt, robots.txt AI crawler, or JSON-LD checks, and preview local patches with parrotrank audit apply-local --project <slug> --target . --dry-run --json.",
        toolsUsed: "run_technical_aeo_audit · parrotrank audit apply-local",
      },
      {
        title: "Save Brand Memory & Queue Comparison Page PR",
        prompt:
          "Read manage_brand_memory, add our verified SOC 2 proof point, queue a Brand vs. RankSpot comparison page via generate_comparison_page, and inspect review_action_queue so I can approve the GitHub PR in /app.",
        toolsUsed:
          "manage_brand_memory · generate_comparison_page · review_action_queue",
      },
    ],
    safetyNote:
      "OAuth 2.1 DCR + PKCE S256 keeps workspace access scoped while CLI credentials stay in ~/.config/parrotrank/credentials.json (chmod 600). generate_comparison_page always pauses in the Human-in-the-Loop Approval Queue — MCP and CLI tokens are blocked from self-approving GitHub PRs, requiring a human click inside /app.",
  },
  {
    slug: "cursor",
    name: "Cursor",
    category: "coding_ide",
    featuredInNav: true,
    badge: "Remote MCP + CLI",
    shortDescription:
      "Remote MCP in .cursor/mcp.json paired with --dry-run local AEO codebase fixes.",
    headline: "ParrotRank for Cursor: Streamable HTTP MCP & Local AEO Patches",
    summary:
      "Add ParrotRank to Cursor via .cursor/mcp.json and the parrotrank CLI so Composer can audit your live site, apply /llms.txt and JSON-LD patches locally, and draft competitor MDX pages.",
    quickAnswer:
      "Wire Cursor to ParrotRank by adding https://api.parrotrank.com/mcp to .cursor/mcp.json (OAuth 2.1 DCR + PKCE S256) and running npm install -g parrotrank && parrotrank auth login for local --dry-run codebase fixes guided by skills/parrotrank/SKILL.md.",
    updatedAt: "2026-12-05",
    keywords: [
      "Cursor MCP AEO",
      "ParrotRank Cursor",
      "cursor mcp.json parrotrank",
      "Cursor SEO automation",
      "llms.txt Cursor workflow",
    ],
    connectionMethod: "mcp",
    docsHref: "/docs/mcp",
    docsLabel: "Read MCP & CLI Docs",
    setupTitle: "Configure Cursor MCP & Local Patch CLI",
    setupFilename: ".cursor/mcp.json",
    setupSnippet: `{
  "mcpServers": {
    "parrotrank": {
      "url": "https://api.parrotrank.com/mcp"
    }
  }
}`,
    setupSteps: [
      {
        title: "Add ParrotRank to .cursor/mcp.json",
        description:
          "Configure the Remote Streamable HTTP MCP server (https://api.parrotrank.com/mcp) in project or global Cursor settings.",
      },
      {
        title: "Authenticate via OAuth 2.1 PKCE S256",
        description:
          "Complete the browser consent flow on /oauth/consent once when Cursor connects — no static bearer token copying required.",
      },
      {
        title: "Pair with parrotrank CLI & SKILL.md",
        description:
          "Install the CLI so Cursor Agent can inspect JSON-formatted audit diffs locally before writing files.",
        command:
          "npm install -g parrotrank && parrotrank auth login && parrotrank auth status --json",
      },
    ],
    examplePrompts: [
      {
        title: "Technical AEO Audit & Safe Local Patch Preview",
        prompt:
          "Use run_technical_aeo_audit on our domain, then run parrotrank audit apply-local --project <slug> --target . --dry-run --json in terminal and explain each proposed /llms.txt or JSON-LD change before applying.",
        toolsUsed: "run_technical_aeo_audit · parrotrank audit apply-local",
      },
      {
        title: "Enforce Brand Memory Rules in Comparison Drafts",
        prompt:
          "Fetch manage_brand_memory (list), save our updated latency benchmark under proof_points, and queue a Peec AI comparison MDX page via generate_comparison_page targeting content/vs/peec-ai.mdx.",
        toolsUsed: "manage_brand_memory · generate_comparison_page",
      },
      {
        title: "Trigger Grounded Visibility Sweep & Check Gaps",
        prompt:
          "Queue a fresh multi-LLM check with run_visibility_check (subject to 15-minute cooldown), then inspect GitHub and Reddit citation opportunities via get_offsite_citation_gaps.",
        toolsUsed: "run_visibility_check · get_offsite_citation_gaps",
      },
    ],
    safetyNote:
      "Credentials remain out of Cursor's prompt context in OAuth 2.1 PKCE tokens or chmod 600 ~/.config/parrotrank/credentials.json. parrotrank audit apply-local guards against path traversal and symlinks, while generate_comparison_page always pauses in the Human-in-the-Loop Approval Queue until approved in /app.",
  },
  {
    slug: "antigravity",
    name: "Antigravity",
    category: "coding_ide",
    featuredInNav: true,
    badge: "Remote MCP + SKILL.md",
    shortDescription:
      "Configure ~/.gemini/config/mcp_config.json + .agents/skills/parrotrank/SKILL.md.",
    headline: "ParrotRank for Antigravity: Streamable HTTP MCP & Agent Skills",
    summary:
      "Connect Google Antigravity IDE and agy agents to ParrotRank via ~/.gemini/config/mcp_config.json (url: https://api.parrotrank.com/mcp) and .agents/skills/parrotrank/SKILL.md for safe AEO audits and PR drafts.",
    quickAnswer:
      "Add ParrotRank under mcpServers in ~/.gemini/config/mcp_config.json (or ~/.gemini/antigravity/mcp_config.json) with url set to https://api.parrotrank.com/mcp so Antigravity connects over Streamable HTTP MCP (OAuth 2.1 DCR + PKCE S256). Mount skills/parrotrank/SKILL.md under .agents/skills/parrotrank/SKILL.md and install the parrotrank CLI for --dry-run local /llms.txt and JSON-LD diffs.",
    updatedAt: "2026-12-05",
    keywords: [
      "Antigravity MCP AEO",
      "ParrotRank Antigravity",
      "mcp_config.json parrotrank",
      "Google Antigravity IDE skills",
      "AEO coding agent",
    ],
    connectionMethod: "mcp",
    docsHref: "/docs/mcp",
    docsLabel: "Read MCP & SKILL.md Docs",
    setupTitle: "Configure Antigravity mcp_config.json & Agent Skill",
    setupFilename: "~/.gemini/config/mcp_config.json",
    setupSnippet: `{
  "mcpServers": {
    "parrotrank": {
      "url": "https://api.parrotrank.com/mcp"
    }
  }
}

# Optional workspace skill & --dry-run diff previews in Antigravity:
# mkdir -p .agents/skills/parrotrank && cp skills/parrotrank/SKILL.md .agents/skills/parrotrank/SKILL.md
# npm install -g parrotrank && parrotrank auth login`,
    setupSteps: [
      {
        title: "Add url in ~/.gemini/config/mcp_config.json",
        description:
          "Register ParrotRank under mcpServers using Streamable HTTP transport (url: https://api.parrotrank.com/mcp; global config or ~/.gemini/antigravity/mcp_config.json) and verify under Additional Options (...) -> MCP Servers.",
      },
      {
        title: "Authorize via OAuth 2.1 DCR + PKCE S256",
        description:
          "Sign in with Google or GitHub on /oauth/consent when Antigravity connects to enable read, write, and mcp scopes with zero static tokens.",
      },
      {
        title: "Mount SKILL.md & preview local diffs via CLI",
        description:
          "Place skills/parrotrank/SKILL.md in .agents/skills/parrotrank/SKILL.md (or ~/.gemini/config/skills/) so Antigravity agents preview /llms.txt and JSON-LD patches cleanly with --dry-run.",
        command:
          "npm install -g parrotrank && parrotrank auth login && parrotrank audit apply-local --project <slug> --target . --dry-run --json",
      },
    ],
    examplePrompts: [
      {
        title: "Run Technical AEO Audit & Preview Local Diffs",
        prompt:
          "Call run_technical_aeo_audit on our site, inspect the score and failing checks, and run parrotrank audit apply-local --project <slug> --target . --dry-run --json before making edits.",
        toolsUsed: "run_technical_aeo_audit · parrotrank audit apply-local",
      },
      {
        title: "Inspect Multi-Engine SoV & GitHub Citation Gaps",
        prompt:
          "Use get_visibility_report (days: 30) and get_offsite_citation_gaps (sourceType: github, minScore: 65) to find developer repos, Reddit threads, and awesome-lists we are missing from.",
        toolsUsed: "get_visibility_report · get_offsite_citation_gaps",
      },
      {
        title: "Stage Brand-Grounded Comparison PR in Approval Queue",
        prompt:
          "Review manage_brand_memory, save our latest benchmark under proof_points, queue a RankSpot comparison draft with generate_comparison_page, and inspect pending approvals via review_action_queue.",
        toolsUsed:
          "manage_brand_memory · generate_comparison_page · review_action_queue",
      },
    ],
    safetyNote:
      "Antigravity authenticates over scoped OAuth 2.1 DCR + PKCE S256 while CLI credentials stay in chmod 600 ~/.config/parrotrank/credentials.json — raw secrets never enter prompt context. Generated comparison pages stop in pending_approval and GitHub PRs only open after explicit human approval inside /app.",
  },
  {
    slug: "vscode",
    name: "VS Code & Copilot",
    category: "coding_ide",
    featuredInNav: true,
    badge: "Remote MCP + CLI",
    shortDescription:
      "Workspace .vscode/mcp.json HTTP server config + local patch diffing via CLI.",
    headline:
      "ParrotRank for VS Code & Copilot: .vscode/mcp.json & Local Diffs",
    summary:
      "Add ParrotRank to .vscode/mcp.json in VS Code Copilot Agent mode using type: http (https://api.parrotrank.com/mcp) and pair with parrotrank CLI --dry-run patch diffing.",
    quickAnswer:
      "Configure VS Code and GitHub Copilot Agent Mode by adding ParrotRank to .vscode/mcp.json with type set to http and url set to https://api.parrotrank.com/mcp. VS Code handles OAuth 2.1 DCR + PKCE S256 automatically, and parrotrank audit apply-local --dry-run lets you inspect local diffs cleanly.",
    updatedAt: "2026-12-05",
    keywords: [
      "VS Code MCP config",
      "GitHub Copilot MCP SEO",
      ".vscode/mcp.json parrotrank",
      "VS Code AEO workflow",
      "Copilot agent MCP",
    ],
    connectionMethod: "mcp",
    docsHref: "/docs/mcp",
    docsLabel: "Read Remote MCP Docs",
    setupTitle: "Add ParrotRank to .vscode/mcp.json",
    setupFilename: ".vscode/mcp.json",
    setupSnippet: `{
  "servers": {
    "parrotrank": {
      "type": "http",
      "url": "https://api.parrotrank.com/mcp"
    }
  }
}`,
    setupSteps: [
      {
        title: "Create or update .vscode/mcp.json",
        description:
          "Declare parrotrank under servers using VS Code's http type and https://api.parrotrank.com/mcp endpoint.",
      },
      {
        title: "Complete OAuth 2.1 PKCE sign-in",
        description:
          "Start the server in VS Code and sign in on /oauth/consent so Copilot Agent Mode receives scoped OAuth tokens without static secrets.",
      },
      {
        title: "Diff technical fixes locally with CLI",
        description:
          "Install the parrotrank CLI to preview suggested /llms.txt and metadata patches inside VS Code terminal.",
        command:
          "npm install -g parrotrank && parrotrank auth login && parrotrank audit apply-local --project <slug> --target . --dry-run --json",
      },
    ],
    examplePrompts: [
      {
        title: "Audit Live Site & Inspect Suggested Patches",
        prompt:
          "Run run_technical_aeo_audit on our domain, then execute parrotrank audit apply-local --project <slug> --target . --dry-run --json and review the proposed file paths before applying.",
        toolsUsed: "run_technical_aeo_audit · parrotrank audit apply-local",
      },
      {
        title: "Check 30-Day Share-of-Voice & Citation Delta",
        prompt:
          "Call list_projects and get_visibility_report (days: 30) to identify prompts where competitors are cited ahead of us on ChatGPT, Perplexity, and Claude.",
        toolsUsed: "list_projects · get_visibility_report",
      },
      {
        title: "Queue Alternative Page for Team Review",
        prompt:
          "Update manage_brand_memory with our verified metrics and call generate_comparison_page targeting Profound so our team can approve the GitHub PR in /app.",
        toolsUsed: "manage_brand_memory · generate_comparison_page",
      },
    ],
    safetyNote:
      "VS Code Copilot authenticates over OAuth 2.1 DCR + PKCE S256 with zero raw keys in chat history. parrotrank audit apply-local validates repo path containment, and generated comparison pages wait in /app for human approval.",
  },
  {
    slug: "cline",
    name: "Cline & Roo Code",
    category: "coding_ide",
    featuredInNav: true,
    badge: "Remote MCP + CLI",
    shortDescription:
      "Streamable HTTP config in cline_mcp_settings.json + parrotrank CLI --json.",
    headline:
      "ParrotRank for Cline & Roo Code: Streamable HTTP MCP & CLI --json",
    summary:
      "Connect Cline or Roo Code to ParrotRank via cline_mcp_settings.json (type: streamableHttp, url: https://api.parrotrank.com/mcp) plus parrotrank --json CLI commands.",
    quickAnswer:
      "Add ParrotRank to cline_mcp_settings.json using type streamableHttp and url https://api.parrotrank.com/mcp (OAuth 2.1 DCR + PKCE S256), or run deterministic parrotrank --json terminal commands guided by skills/parrotrank/SKILL.md inside Cline and Roo Code.",
    updatedAt: "2026-12-05",
    keywords: [
      "Cline MCP server",
      "Roo Code MCP SEO",
      "cline_mcp_settings.json parrotrank",
      "streamableHttp MCP",
      "parrotrank CLI JSON",
    ],
    connectionMethod: "mcp",
    docsHref: "/docs/mcp",
    docsLabel: "Read MCP & CLI Docs",
    setupTitle: "Configure cline_mcp_settings.json & CLI --json",
    setupFilename: "cline_mcp_settings.json",
    setupSnippet: `{
  "mcpServers": {
    "parrotrank": {
      "type": "streamableHttp",
      "url": "https://api.parrotrank.com/mcp"
    }
  }
}

# Companion terminal CLI with --json output:
# npm install -g parrotrank && parrotrank auth login`,
    setupSteps: [
      {
        title: "Add ParrotRank to cline_mcp_settings.json",
        description:
          "Set type to streamableHttp and url to https://api.parrotrank.com/mcp in Cline or Roo Code's MCP server settings.",
      },
      {
        title: "Authorize workspace via OAuth 2.1 PKCE",
        description:
          "Complete browser consent on /oauth/consent so Cline/Roo Code gains scoped access to all 8 ParrotRank MCP tools.",
      },
      {
        title: "Use parrotrank --json for local terminal tasks",
        description:
          "Install the CLI and attach skills/parrotrank/SKILL.md so terminal commands always pass --json and avoid raw secrets.",
        command:
          "npm install -g parrotrank && parrotrank auth login && parrotrank projects list --json",
      },
    ],
    examplePrompts: [
      {
        title: "JSON Technical Audit & Dry-Run Repo Fix",
        prompt:
          "Run parrotrank audit run --project <slug> --json, then preview local patches with parrotrank audit apply-local --project <slug> --target . --dry-run --json before writing any files.",
        toolsUsed: "parrotrank audit run · audit apply-local",
      },
      {
        title: "Discover Off-Site Reddit & X Citation Gaps",
        prompt:
          "Call get_offsite_citation_gaps (minScore: 65) via MCP and group the highest-priority Reddit, GitHub, and X URLs where competitors appear without us.",
        toolsUsed: "get_offsite_citation_gaps",
      },
      {
        title: "Save Brand Memory & Draft Comparison MDX",
        prompt:
          "Read manage_brand_memory, add our do_not_say positioning rule, and queue a RankSpot comparison page via generate_comparison_page.",
        toolsUsed: "manage_brand_memory · generate_comparison_page",
      },
    ],
    safetyNote:
      "Cline and Roo Code never handle raw provider keys in prompts — OAuth 2.1 PKCE tokens and chmod 600 ~/.config/parrotrank/credentials.json isolate auth, while queued comparison PRs pause in /app until approved by a human.",
  },
  {
    slug: "gemini",
    name: "Gemini CLI",
    category: "coding_ide",
    featuredInNav: true,
    badge: "Remote MCP + SKILL.md",
    shortDescription:
      "Configure ~/.gemini/settings.json (httpUrl) + skills/parrotrank/SKILL.md.",
    headline:
      "ParrotRank for Gemini CLI: settings.json MCP & SKILL.md",
    summary:
      "Connect Gemini CLI to ParrotRank via ~/.gemini/settings.json (httpUrl: https://api.parrotrank.com/mcp) and skills/parrotrank/SKILL.md for automated AEO audits and PR drafts.",
    quickAnswer:
      "Add ParrotRank under mcpServers in ~/.gemini/settings.json using httpUrl set to https://api.parrotrank.com/mcp (OAuth 2.1 DCR + PKCE S256) and load skills/parrotrank/SKILL.md with the parrotrank CLI for deterministic --json terminal workflows and safe local diffs.",
    updatedAt: "2026-12-05",
    keywords: [
      "Gemini CLI MCP",
      "gemini settings.json httpUrl",
      "ParrotRank Gemini CLI",
      "Google AI search AEO CLI",
      "SKILL.md AEO",
    ],
    connectionMethod: "mcp",
    docsHref: "/docs/mcp",
    docsLabel: "Read MCP & CLI Docs",
    setupTitle: "Configure ~/.gemini/settings.json & SKILL.md",
    setupFilename: "~/.gemini/settings.json",
    setupSnippet: `{
  "mcpServers": {
    "parrotrank": {
      "httpUrl": "https://api.parrotrank.com/mcp"
    }
  }
}

# Optional CLI + SKILL.md for local repo patches:
# npm install -g parrotrank && parrotrank auth login`,
    setupSteps: [
      {
        title: "Add httpUrl in ~/.gemini/settings.json",
        description:
          "Register ParrotRank under mcpServers with httpUrl pointing to https://api.parrotrank.com/mcp for Streamable HTTP transport.",
      },
      {
        title: "Authorize once via OAuth 2.1 PKCE S256",
        description:
          "Approve scoped access (read, write, mcp) on /oauth/consent in your browser — Gemini CLI discovers OAuth endpoints automatically.",
      },
      {
        title: "Load skills/parrotrank/SKILL.md with CLI",
        description:
          "Install the parrotrank CLI so Gemini CLI can preview local /llms.txt and JSON-LD diffs with --dry-run.",
        command:
          "npm install -g parrotrank && parrotrank auth login && parrotrank auth status --json",
      },
    ],
    examplePrompts: [
      {
        title: "Multi-Engine Visibility & Google AIO Check",
        prompt:
          "Call list_projects and get_visibility_report (days: 30) to check our Google AI Overviews, ChatGPT, Perplexity, and Claude citation rates and flag drops.",
        toolsUsed: "list_projects · get_visibility_report",
      },
      {
        title: "Audit Domain & Preview Repo Patch Diffs",
        prompt:
          "Run run_technical_aeo_audit via MCP, then execute parrotrank audit apply-local --project <slug> --target . --dry-run --json to inspect suggested changes before editing files.",
        toolsUsed: "run_technical_aeo_audit · parrotrank audit apply-local",
      },
      {
        title: "Queue Brand-Grounded Comparison Page",
        prompt:
          "Check manage_brand_memory, queue an Otterly.AI comparison page with generate_comparison_page, and inspect pending approvals using review_action_queue.",
        toolsUsed:
          "manage_brand_memory · generate_comparison_page · review_action_queue",
      },
    ],
    safetyNote:
      "OAuth 2.1 DCR + PKCE S256 and chmod 600 ~/.config/parrotrank/credentials.json keep credentials out of Gemini CLI context. Queued comparison pages stop in pending_approval and require human approval in /app.",
  },

  // 3. Personal & Terminal Agents
  {
    slug: "openclaw",
    name: "OpenClaw",
    category: "personal_cli",
    featuredInNav: true,
    badge: "CLI + SKILL.md",
    shortDescription:
      "Official skills/parrotrank/SKILL.md + zero-secret parrotrank CLI with --json output.",
    headline: "ParrotRank for OpenClaw: Official Agent Skill & CLI",
    summary:
      "Equip OpenClaw agents with skills/parrotrank/SKILL.md and the parrotrank npm CLI so autonomous AEO checks, citation gap discovery, and comparison drafts run with zero API keys in prompt context.",
    quickAnswer:
      "Install npm install -g parrotrank && parrotrank auth login and load skills/parrotrank/SKILL.md (indexed in launch/clawhub.json) into OpenClaw. Tokens stay locally in ~/.config/parrotrank/credentials.json (chmod 600), every command supports --json, and comparison PRs wait for human approval in /app.",
    updatedAt: "2026-12-05",
    keywords: [
      "OpenClaw ParrotRank",
      "SKILL.md AEO",
      "ClawHub parrotrank",
      "parrotrank CLI OpenClaw",
      "agentic SEO skill",
    ],
    connectionMethod: "cli",
    docsHref: "/docs/cli",
    docsLabel: "Read CLI & SKILL.md Docs",
    setupTitle: "Install parrotrank CLI & Load skills/parrotrank/SKILL.md",
    setupFilename: "openclaw-setup.sh",
    setupSnippet: `# 1. Install the official CLI & verify local OAuth PKCE credentials (chmod 600)
npm install -g parrotrank && parrotrank auth login
parrotrank auth status --json

# 2. Load skills/parrotrank/SKILL.md in OpenClaw (never use raw curl with API keys)`,
    setupSteps: [
      {
        title: "Install parrotrank CLI globally",
        description:
          "Give OpenClaw deterministic --json subcommands instead of raw curl calls.",
        command: "npm install -g parrotrank",
      },
      {
        title: "Authenticate once via browser OAuth PKCE",
        description:
          "Run parrotrank auth login so OAuth tokens write exclusively to ~/.config/parrotrank/credentials.json with chmod 600 permissions.",
        command: "parrotrank auth login && parrotrank auth status --json",
      },
      {
        title: "Attach skills/parrotrank/SKILL.md",
        description:
          "Load skills/parrotrank/SKILL.md (published as parrotrank in ClawHub) so OpenClaw follows read-first workflows and respects the Human-in-the-Loop Approval Queue.",
      },
    ],
    examplePrompts: [
      {
        title: "Automated Daily Share-of-Voice Check",
        prompt:
          "Follow skills/parrotrank/SKILL.md: run parrotrank projects list --json and parrotrank visibility summary --project <slug> --days 30 --json to report our latest ChatGPT, Perplexity, Claude, and Google AIO standings.",
        toolsUsed: "parrotrank projects list · visibility summary",
      },
      {
        title: "Surface High-Value Reddit & GitHub Citation Gaps",
        prompt:
          "Run parrotrank citations gaps --project <slug> --source reddit --min-score 65 --json, list the top threads citing competitors, and draft non-promotional technical reply outlines.",
        toolsUsed: "parrotrank citations gaps",
      },
      {
        title: "Audit Site & Queue Comparison Page Draft",
        prompt:
          "Execute parrotrank audit run --project <slug> --json, queue a RankSpot comparison draft with parrotrank page generate --project <slug> --competitor \"RankSpot\" --type comparison --json, and print pending items from parrotrank actions list --project <slug> --status pending_approval --json.",
        toolsUsed:
          "parrotrank audit run · page generate · actions list",
      },
    ],
    safetyNote:
      "skills/parrotrank/SKILL.md forbids raw curl commands with secrets so tokens remain isolated in ~/.config/parrotrank/credentials.json (chmod 600). Even if an agent calls parrotrank actions approve, the API rejects OAuth and API key tokens with HTTP 403 — only a human browser session in /app can approve a GitHub PR.",
  },
  {
    slug: "codex",
    name: "Codex",
    category: "personal_cli",
    featuredInNav: true,
    badge: "CLI + SKILL.md",
    shortDescription:
      "Deterministic --json CLI commands + skills/parrotrank/SKILL.md for coding sandboxes.",
    headline: "ParrotRank for Codex: Zero-Secret AEO CLI & SKILL.md",
    summary:
      "Run ParrotRank inside OpenAI Codex CLI or cloud coding tasks using parrotrank (--json) and skills/parrotrank/SKILL.md to audit sites, preview local /llms.txt patches, and draft comparison MDX PRs.",
    quickAnswer:
      "Use npm install -g parrotrank && parrotrank auth login alongside skills/parrotrank/SKILL.md in Codex so coding agents inspect --json AEO audits, run --dry-run local repo patches, and queue fact-checked comparison pages safely behind the Human-in-the-Loop Approval Queue.",
    updatedAt: "2026-12-05",
    keywords: [
      "OpenAI Codex CLI SEO",
      "ParrotRank Codex",
      "SKILL.md Codex",
      "parrotrank CLI JSON",
      "AEO coding agent",
    ],
    connectionMethod: "cli",
    docsHref: "/docs/cli",
    docsLabel: "Read CLI & SKILL.md Docs",
    setupTitle: "Connect Codex with parrotrank CLI & SKILL.md",
    setupFilename: "codex-setup.sh",
    setupSnippet: `# Install CLI and verify OAuth PKCE credentials (stored at chmod 600)
npm install -g parrotrank && parrotrank auth login
parrotrank projects list --json

# Guide Codex behavior using repo skill: skills/parrotrank/SKILL.md`,
    setupSteps: [
      {
        title: "Install parrotrank CLI",
        description:
          "Install the global binary so Codex runs structured --json subcommands cleanly.",
        command: "npm install -g parrotrank",
      },
      {
        title: "Sign in locally or configure CI env",
        description:
          "Run parrotrank auth login locally (~/.config/parrotrank/credentials.json, chmod 600) or inject PARROTRANK_API_KEY via secure environment config in headless runners.",
        command: "parrotrank auth login && parrotrank auth status --json",
      },
      {
        title: "Reference skills/parrotrank/SKILL.md (or Remote MCP)",
        description:
          "Include skills/parrotrank/SKILL.md in agent instructions for --dry-run safety, or connect MCP-capable Codex setups to https://api.parrotrank.com/mcp.",
      },
    ],
    examplePrompts: [
      {
        title: "Run Audit & Preview Repo Patch Diffs",
        prompt:
          "Using skills/parrotrank/SKILL.md, run parrotrank audit run --project <slug> --json, inspect the output, and run parrotrank audit apply-local --project <slug> --target . --dry-run --json to verify proposed files before applying.",
        toolsUsed: "parrotrank audit run · audit apply-local",
      },
      {
        title: "Update Brand Memory & Queue Comparison MDX",
        prompt:
          "Save our latest benchmark with parrotrank memory set --project <slug> --category proof_points --key aeo_score --content \"100/100 technical AEO score\" --json, then queue an Otterly.AI comparison page via parrotrank page generate --project <slug> --competitor \"Otterly.AI\" --type comparison --json.",
        toolsUsed: "parrotrank memory set · page generate",
      },
      {
        title: "Verify 7-Day Visibility & Trigger Sweep",
        prompt:
          "Check parrotrank visibility summary --project <slug> --days 7 --json and queue an updated multi-LLM sweep with parrotrank visibility sweep --project <slug> --json.",
        toolsUsed: "parrotrank visibility summary · visibility sweep",
      },
    ],
    safetyNote:
      "Tokens stored via parrotrank auth login stay on disk with chmod 600 (~/.config/parrotrank/credentials.json) outside Codex prompt transcripts. audit apply-local enforces path/symlink containment, and queued PRs pause in the Human-in-the-Loop Approval Queue until approved in /app.",
  },
  {
    slug: "hermes",
    name: "Hermes Agent",
    category: "personal_cli",
    featuredInNav: false,
    badge: "CLI + SKILL.md",
    shortDescription:
      "Automated --json AEO telemetry & citation gap digests via skills/parrotrank/SKILL.md.",
    headline:
      "ParrotRank for Hermes Agent: CLI Telemetry & Citation Gap Digests",
    summary:
      "Pair Hermes Agent with skills/parrotrank/SKILL.md and the parrotrank CLI (chmod 600 OAuth credentials) to generate structured --json AI visibility summaries, citation gap reports, and queued PR alerts.",
    quickAnswer:
      "Install npm install -g parrotrank && parrotrank auth login and attach skills/parrotrank/SKILL.md to Hermes Agent. Credentials live safely in ~/.config/parrotrank/credentials.json (chmod 600) while Hermes runs --json visibility summaries and citation gap digests with zero raw API keys in context.",
    updatedAt: "2026-12-05",
    keywords: [
      "Hermes Agent SEO",
      "ParrotRank Hermes",
      "SKILL.md CLI digest",
      "parrotrank CLI JSON",
      "AI search citation digest",
    ],
    connectionMethod: "cli",
    docsHref: "/docs/cli",
    docsLabel: "Read CLI & SKILL.md Docs",
    setupTitle: "Connect Hermes Agent via CLI & SKILL.md",
    setupFilename: "hermes-setup.sh",
    setupSnippet: `# Install official CLI and store OAuth PKCE tokens locally (chmod 600)
npm install -g parrotrank && parrotrank auth login
parrotrank auth status --json

# Attach skills/parrotrank/SKILL.md to Hermes Agent skills`,
    setupSteps: [
      {
        title: "Install parrotrank CLI",
        description:
          "Install parrotrank globally so Hermes Agent uses typed --json commands rather than raw HTTP calls.",
        command: "npm install -g parrotrank",
      },
      {
        title: "Authenticate once via browser OAuth PKCE",
        description:
          "Run parrotrank auth login so credentials persist in ~/.config/parrotrank/credentials.json with chmod 600 file permissions.",
        command: "parrotrank auth login && parrotrank auth status --json",
      },
      {
        title: "Load skills/parrotrank/SKILL.md",
        description:
          "Provide skills/parrotrank/SKILL.md so Hermes Agent pulls Share-of-Voice summaries, citation gaps, and pending approvals consistently.",
      },
    ],
    examplePrompts: [
      {
        title: "Morning Visibility & Share-of-Voice Digest",
        prompt:
          "Follow skills/parrotrank/SKILL.md: execute parrotrank visibility summary --project <slug> --days 7 --json and summarize engine-level citation changes.",
        toolsUsed: "parrotrank visibility summary",
      },
      {
        title: "High-Score Community Citation Gap Briefing",
        prompt:
          "Run parrotrank citations gaps --project <slug> --source reddit --min-score 65 --json and format the top threads where competitors outrank us.",
        toolsUsed: "parrotrank citations gaps",
      },
      {
        title: "Check Approval Queue & Queue Comparison Draft",
        prompt:
          "Run parrotrank page generate --project <slug> --competitor \"Peec AI\" --type comparison --json and list pending drafts via parrotrank actions list --project <slug> --status pending_approval --json.",
        toolsUsed: "parrotrank page generate · actions list",
      },
    ],
    safetyNote:
      "Hermes Agent reads --json CLI output authenticated via chmod 600 ~/.config/parrotrank/credentials.json so tokens never enter conversation history. Approving queued actions is blocked for CLI/OAuth tokens (HTTP 403) and requires a human click in /app.",
  },

  // 4. Automation & CI/CD
  {
    slug: "n8n",
    name: "n8n",
    category: "automation_ci",
    featuredInNav: true,
    badge: "n8n Community Node",
    shortDescription:
      "Trigger Slack/Telegram alerts on high-score citation gaps & automate weekly AEO workflows.",
    headline: "ParrotRank for n8n: Citation Gap Alerts & AEO Workflows",
    summary:
      "Install n8n-nodes-parrotrank to poll for high-score off-site citation gaps, automate scheduled visibility sweeps and audits, and queue comparison page drafts for human approval.",
    quickAnswer:
      "Install n8n-nodes-parrotrank in self-hosted or cloud n8n and import packages/n8n-node/templates/autopilot-aeo-workflow.json. Use ParrotRank Trigger (citation_gap / pending_approval with built-in ID deduplication) and ParrotRank Action (summary, sweep, gaps, auditRun, generatePage, listActions) backed by encrypted n8n credentials.",
    updatedAt: "2026-12-05",
    keywords: [
      "n8n-nodes-parrotrank",
      "n8n AEO automation",
      "ParrotRank n8n node",
      "Reddit citation gap Slack alert",
      "automated GEO workflow",
    ],
    connectionMethod: "n8n",
    docsHref: "/docs/n8n",
    docsLabel: "Read n8n Node Docs",
    setupTitle: "Install n8n-nodes-parrotrank & Import Autopilot Template",
    setupFilename: "n8n-setup.sh",
    setupSnippet: `# Install the official n8n community node package
npm install n8n-nodes-parrotrank

# Included Nodes:
# - ParrotRank Trigger (events: citation_gap, pending_approval)
# - ParrotRank Action  (summary, sweep, gaps, auditRun, generatePage, listActions)
# Ready-to-import workflow JSON:
# packages/n8n-node/templates/autopilot-aeo-workflow.json`,
    setupSteps: [
      {
        title: "Install n8n-nodes-parrotrank",
        description:
          "Add n8n-nodes-parrotrank from n8n Settings -> Community Nodes or install via npm in your self-hosted n8n container.",
        command: "npm install n8n-nodes-parrotrank",
      },
      {
        title: "Create ParrotRank API credentials",
        description:
          "Set Base URL to https://api.parrotrank.com (or your self-hosted API URL) and paste a workspace key (pr_live_...) generated inside /app/settings.",
      },
      {
        title: "Import autopilot-aeo-workflow.json",
        description:
          "Load packages/n8n-node/templates/autopilot-aeo-workflow.json to trigger on high-score citation gaps (minScore >= 75) and queue comparison drafts for human review.",
      },
    ],
    examplePrompts: [
      {
        title: "Citation Gap Alert -> Draft Comparison Page -> Slack",
        prompt:
          "Configure ParrotRank Trigger on citation_gap (minScore: 75), chain ParrotRank Action (operation: generatePage, pageType: comparison), and send the pending Approval Queue link to our #growth-aeo Slack channel.",
        toolsUsed: "ParrotRank Trigger · ParrotRank Action (generatePage)",
      },
      {
        title: "Weekly Multi-LLM Visibility & Reddit Radar Digest",
        prompt:
          "Build a weekly Cron workflow calling ParrotRank Action (summary, days: 30) and (gaps, sourceType: reddit, minScore: 65) to post Share-of-Voice deltas and top community threads to Telegram.",
        toolsUsed: "ParrotRank Action (summary · gaps)",
      },
      {
        title: "Post-Deploy Technical AEO Health Check",
        prompt:
          "Trigger ParrotRank Action (auditRun) from our GitHub release webhook and alert our engineering channel whenever Technical AEO Audit scores drop below 90.",
        toolsUsed: "ParrotRank Action (auditRun · listActions)",
      },
    ],
    safetyNote:
      "Workspace API keys (pr_live_...) are stored inside n8n's encrypted credential vault rather than workflow prompts. Automated generatePage operations always pause in the Human-in-the-Loop Approval Queue — API key tokens cannot approve or merge GitHub PRs (HTTP 403), ensuring human sign-off in /app.",
  },
  {
    slug: "github-actions",
    name: "GitHub Actions",
    category: "automation_ci",
    featuredInNav: true,
    badge: "CI/CD Workflow",
    shortDescription:
      "Automated .github/workflows/aeo-audit.yml using PARROTRANK_API_KEY & npx parrotrank.",
    headline: "ParrotRank for GitHub Actions: Scheduled AEO Audits in CI",
    summary:
      "Run ParrotRank Technical AEO Audits and visibility checks automatically on deploy or weekly cron inside GitHub Actions using npx parrotrank, PARROTRANK_API_KEY, and PARROTRANK_API_URL.",
    quickAnswer:
      "Add .github/workflows/aeo-audit.yml to run npx parrotrank audit run --project <slug> --json and npx parrotrank visibility summary --project <slug> --days 7 --json on weekly cron or deploy webhooks, authenticated via GitHub Encrypted Secrets (PARROTRANK_API_KEY) and PARROTRANK_API_URL.",
    updatedAt: "2026-12-05",
    keywords: [
      "GitHub Actions AEO audit",
      "ParrotRank CI workflow",
      "aeo-audit.yml parrotrank",
      "PARROTRANK_API_KEY GitHub Actions",
      "automated llms.txt CI check",
    ],
    connectionMethod: "cli",
    docsHref: "/docs/cli",
    docsLabel: "Read CLI & CI Docs",
    setupTitle: "Add .github/workflows/aeo-audit.yml to Your Repository",
    setupFilename: ".github/workflows/aeo-audit.yml",
    setupSnippet: `name: ParrotRank AEO Audit
on:
  schedule:
    - cron: "0 6 * * 1"
  workflow_dispatch:

jobs:
  aeo-audit:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: "22"
      - name: Run Technical AEO Audit & Visibility Summary
        env:
          PARROTRANK_API_KEY: \${{ secrets.PARROTRANK_API_KEY }}
          PARROTRANK_API_URL: https://parrotrank.com
        run: |
          npx parrotrank audit run --project <slug> --json
          npx parrotrank visibility summary --project <slug> --days 7 --json`,
    setupSteps: [
      {
        title: "Create a workspace API key in /app/settings",
        description:
          "Generate a scoped workspace key (pr_live_...) in Settings -> Workspace API Keys and store it as PARROTRANK_API_KEY inside GitHub Repository Secrets.",
      },
      {
        title: "Commit .github/workflows/aeo-audit.yml",
        description:
          "Configure Node 22 and pass PARROTRANK_API_KEY plus PARROTRANK_API_URL (https://parrotrank.com or your self-hosted Docker URL) in job env.",
      },
      {
        title: "Execute --json audit & visibility checks",
        description:
          "Run npx parrotrank audit run --project <slug> --json after deployments or on Monday mornings to monitor /llms.txt, robots.txt AI bots, and JSON-LD.",
        command: "npx parrotrank audit run --project <slug> --json",
      },
    ],
    examplePrompts: [
      {
        title: "Weekly Technical AEO Regression Gate",
        prompt:
          "Create a Monday cron job in .github/workflows/aeo-audit.yml that runs npx parrotrank audit run --project <slug> --json using PARROTRANK_API_KEY and PARROTRANK_API_URL.",
        toolsUsed: "npx parrotrank audit run",
      },
      {
        title: "Post-Deploy Visibility & Citation Gap Snapshot",
        prompt:
          "Run npx parrotrank visibility summary --project <slug> --days 7 --json and npx parrotrank citations gaps --project <slug> --min-score 70 --json after production deployments.",
        toolsUsed: "npx parrotrank visibility summary · citations gaps",
      },
      {
        title: "Queue Scheduled Comparison Draft in CI",
        prompt:
          "Invoke npx parrotrank page generate --project <slug> --competitor \"RankSpot\" --type comparison --json from workflow_dispatch so drafts wait for human review in /app.",
        toolsUsed: "npx parrotrank page generate · actions list",
      },
    ],
    safetyNote:
      "PARROTRANK_API_KEY stays encrypted inside GitHub Actions Secrets and never enters logs or LLM context. API key tokens are strictly blocked from approving or merging PRs (HTTP 403), enforcing human sign-off inside /app.",
  },
];

export function getAgentIntegration(
  slug: string
): AgentIntegrationSpec | undefined {
  return AGENT_INTEGRATIONS.find((agent) => agent.slug === slug);
}
