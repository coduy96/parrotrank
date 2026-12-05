"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Copy } from "lucide-react";

type InterfaceId = "mcp" | "cli" | "n8n" | "docker";

interface InterfaceSpec {
  id: InterfaceId;
  label: string;
  title: string;
  description: string;
  docHref: string;
  docLabel: string;
  filename: string;
  code: string;
}

const DEFAULT_INTERFACE: InterfaceSpec = {
  id: "mcp",
  label: "Remote MCP",
  title: "OAuth 2.1 DCR + PKCE S256 across 8 tools",
  description:
    "Connect Claude Code, Cursor, or ChatGPT Connectors with zero manual token copy-pasting.",
  docHref: "/docs/mcp",
  docLabel: "Read MCP documentation",
  filename: "claude-code.sh",
  code: `# Connect ParrotRank Remote MCP over Streamable HTTP
claude mcp add --transport http parrotrank https://parrotrank.com/mcp

# Authorize safely in your browser via OAuth 2.1 PKCE S256
# Tools: list_projects, get_visibility_report, run_visibility_check,
# get_offsite_citation_gaps, run_technical_aeo_audit, manage_brand_memory...`,
};

const INTERFACES: readonly InterfaceSpec[] = [
  DEFAULT_INTERFACE,
  {
    id: "cli",
    label: "npm CLI",
    title: "Zero-secret terminal workflow with SKILL.md",
    description:
      "Credentials are stored locally at chmod 600 so raw API keys never leak into LLM prompt context.",
    docHref: "/docs/cli",
    docLabel: "Read CLI & SKILL.md guide",
    filename: "terminal.sh",
    code: `npm install -g parrotrank
parrotrank auth login

# Run a grounded audit & surface high-priority Reddit/GitHub gaps
parrotrank audit run --project acme --json
parrotrank citations gaps --project acme --min-score 70 --json`,
  },
  {
    id: "n8n",
    label: "n8n Node",
    title: "Automated Slack & Telegram citation alerts",
    description:
      "Trigger alerts whenever AI engines omit your brand or cite a high-authority third-party thread.",
    docHref: "/docs/n8n",
    docLabel: "Import n8n workflow template",
    filename: "n8n-nodes-parrotrank",
    code: `npm install n8n-nodes-parrotrank

# Included nodes & ready-to-import template:
# 1. ParrotRank Trigger -> New Citation Gap (score >= 70)
# 2. ParrotRank Action  -> Queue Brand vs Competitor MDX Draft
# 3. Slack / Telegram   -> Notify Growth Team for 1-click Approval`,
  },
  {
    id: "docker",
    label: "Self-Host (AGPLv3)",
    title: "2 Docker containers · PostgreSQL + pg-boss",
    description:
      "Run the complete engine on your own server with AES-256-GCM BYOK encryption and zero Redis.",
    docHref: "/docs/quickstart",
    docLabel: "Read Docker Compose guide",
    filename: "docker-compose.sh",
    code: `git clone https://github.com/coduy96/parrotrank.git && cd parrotrank
cp .env.example .env

# Boots PostgreSQL 16 + ParrotRank Web, API, Worker & pg-boss
docker compose --env-file .env -f docker/docker-compose.yml up -d`,
  },
];

export function AgentWorkflowTabs() {
  const [selected, setSelected] = useState<InterfaceId>("mcp");
  const [copied, setCopied] = useState(false);

  const current =
    INTERFACES.find((item) => item.id === selected) ?? DEFAULT_INTERFACE;

  async function handleCopy() {
    await navigator.clipboard.writeText(current.code).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
      <div className="min-w-0 lg:col-span-5">
        <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-subtle">
          Developer &amp; Agent Native
        </p>
        <h2
          id="agents-heading"
          className="heading-display text-display-gradient mt-2.5 text-3xl font-semibold sm:text-4xl"
        >
          Built for AI agents, CI pipelines, and your terminal.
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-ink-muted">
          Operate ParrotRank from Claude Code, Cursor, ChatGPT, n8n, or your own
          Docker host. Raw credentials never enter LLM context, and every site
          change pauses in your Approval Queue before opening a PR.
        </p>

        <div className="mt-6 space-y-2" role="tablist" aria-label="Agent interfaces">
          {INTERFACES.map((item) => {
            const active = item.id === selected;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelected(item.id)}
                className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left transition ${
                  active
                    ? "border-primary/45 bg-surface text-ink"
                    : "border-white/[0.06] bg-transparent text-ink-muted hover:border-white/[0.12] hover:text-ink"
                }`}
              >
                <div>
                  <div className="text-xs font-semibold">{item.title}</div>
                  <div className="mt-0.5 text-[11px] text-ink-subtle">
                    {item.description}
                  </div>
                </div>
                <span
                  className={`ml-3 shrink-0 rounded-md border px-2 py-0.5 font-mono text-[10px] ${
                    active
                      ? "border-primary/35 bg-primary/10 text-primary"
                      : "border-white/[0.08] bg-recessed text-ink-muted"
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="min-w-0 lg:col-span-7">
        <div className="overflow-hidden rounded-2xl border border-white/[0.1] bg-recessed shadow-[0_24px_80px_-24px_rgba(0,0,0,0.9)]">
          <div className="flex items-center justify-between border-b border-white/[0.07] bg-surface/70 px-4 py-2.5">
            <span className="font-mono text-[11px] text-ink-muted">
              {current.filename}
            </span>
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.09] bg-canvas px-2.5 py-1 font-mono text-[11px] text-ink-muted transition hover:border-white/20 hover:text-ink"
            >
              {copied ? (
                <>
                  <Check className="h-3 w-3 text-signal-emerald" aria-hidden="true" />
                  <span className="text-signal-emerald">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" aria-hidden="true" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
          <pre className="min-h-[220px] overflow-x-auto p-5 font-mono text-xs leading-relaxed text-ink/90 sm:p-6">
            <code>{current.code}</code>
          </pre>
          <div className="flex items-center justify-between border-t border-white/[0.07] bg-surface/40 px-5 py-3 text-xs">
            <span className="font-mono text-[11px] text-ink-subtle">
              AGPLv3 · OAuth 2.1 + PKCE S256
            </span>
            <Link
              href={current.docHref}
              className="inline-flex items-center gap-1.5 font-medium text-primary transition hover:text-primary-hover"
            >
              <span>{current.docLabel}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
