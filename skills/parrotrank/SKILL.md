---
name: parrotrank
description: Use ParrotRank via the official CLI to monitor AI Search Visibility (ChatGPT, Perplexity, Claude, Google AI Overviews), discover high-value off-site citation gaps (Reddit, GitHub, X, LinkedIn), run technical AEO audits, manage Brand Memory, and generate comparison pages safely through the Human-in-the-Loop Approval Queue.
---

# ParrotRank Agent Skill

Always operate ParrotRank through the `parrotrank` npm CLI — **never run raw `curl` commands with API keys** so tokens never enter LLM context.

## 1. Install & Verify Auth

```bash
npm install -g parrotrank
parrotrank auth status --json
```

If `auth status` fails, ask the user to authenticate once in their terminal (tokens stay locally in `~/.config/parrotrank/credentials.json` with `chmod 600`):

```bash
parrotrank auth login
```

## 2. Core Agent Workflows (Always pass `--json`)

### Daily AI Visibility & Share-of-Voice Check
```bash
parrotrank projects list --json
parrotrank visibility summary --project <slug> --days 30 --json
parrotrank visibility sweep --project <slug> --json
```

### Find Off-Site Citation Gaps (Reddit, GitHub, X, LinkedIn)
```bash
parrotrank citations gaps --project <slug> --source reddit --min-score 65 --json
parrotrank citations gaps --project <slug> --min-score 70 --json
```

### Audit Technical AEO & Apply Local Patches (`llms.txt`, JSON-LD)
```bash
parrotrank audit run --project <slug> --json
parrotrank audit apply-local --project <slug> --target . --dry-run --json
```

### Save Brand Memory & Draft Comparison Pages (Approval Queue)
```bash
parrotrank memory list --project <slug> --json
parrotrank memory set --project <slug> --category proof_points --key traction --content "2K GitHub stars" --json
parrotrank page generate --project <slug> --competitor "RankSpot" --type comparison --json
parrotrank actions list --project <slug> --status pending_approval --json
```

> **Safety rule:** Never attempt to self-approve PRs from CLI/API/MCP (the API strictly rejects non-browser tokens with HTTP 403). Always direct the human user to inspect the queued draft/file path and click **Approve** in the ParrotRank web dashboard (`/app`).
