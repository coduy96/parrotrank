# n8n-nodes-parrotrank

Official **n8n community node** for [ParrotRank](https://parrotrank.com) — automate AI Search Visibility monitoring across ChatGPT, Perplexity, Claude & Google AI Overviews, alert Slack/Telegram on Reddit/GitHub citation gaps, and queue fact-checked comparison drafts behind a Human-in-the-Loop Approval Gate.

- Website: https://parrotrank.com
- Documentation: https://parrotrank.com/docs/n8n
- Source Code: https://github.com/coduy96/parrotrank

## Install

Install from **n8n Settings → Community Nodes** with package name `n8n-nodes-parrotrank`, or via npm inside your n8n environment:

```bash
npm install n8n-nodes-parrotrank
```

## Credentials

1. Open **ParrotRank → `/app/settings` → Workspace API Keys** and generate a key (`pr_live_...`).
2. In n8n, create **ParrotRank API** credentials:
   - **Base URL**: `https://parrotrank.com` (or your self-hosted Docker URL, e.g. `http://localhost:4000`)
   - **API Key**: `pr_live_...`

## Included Nodes

- **ParrotRank Trigger**: Polls with built-in ID deduplication for:
  - `citation_gap` (On High-Score Off-Site Citation Gap)
  - `pending_action` (On Pending Approval Action)
- **ParrotRank Action**:
  - Get Visibility Summary (`summary`)
  - Queue Visibility Sweep (`sweep`)
  - Get Off-Site Citation Gaps (`gaps`)
  - Queue Technical AEO Audit (`auditRun`)
  - Generate Comparison Page Draft (`generatePage`)
  - List Approval Queue (`listActions`)

A ready-to-import workflow template is included in `templates/autopilot-aeo-workflow.json`.
