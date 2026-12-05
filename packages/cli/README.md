# parrotrank

Official **ParrotRank CLI** for developers and AI agents (Claude Code, OpenClaw, Cursor, Antigravity, Codex, Hermes, GitHub Actions).

Monitors AI Search Visibility across **ChatGPT (`web_search`)**, **Perplexity Sonar**, **Claude (`web_search`)**, and **Google AI Overviews**, surfaces off-site citation gaps (Reddit, GitHub, X, LinkedIn, G2), runs Technical AEO audits with safe `--dry-run` local patches, and queues Brand Memory comparison drafts behind ParrotRank's Human-in-the-Loop Approval Queue.

- Website: https://parrotrank.com
- Documentation: https://parrotrank.com/docs/cli
- Source Code: https://github.com/coduy96/parrotrank

## Install

```bash
npm install -g parrotrank
```

## Authenticate (Zero Raw API Keys in LLM Context)

```bash
parrotrank auth login
parrotrank auth status --json
```

OAuth 2.1 PKCE credentials are saved locally to `~/.config/parrotrank/credentials.json` with `chmod 600` permissions. For CI/CD runners, set `PARROTRANK_API_KEY` (and optional `PARROTRANK_API_URL`, default `https://parrotrank.com`).

## Commands

```bash
# Projects
parrotrank projects list --json
parrotrank projects create --name "Acme" --domain "acme.io" --json

# AI Visibility & Share-of-Voice
parrotrank visibility summary --project <slug-or-id> --days 30 --json
parrotrank visibility sweep --project <slug-or-id> --json

# Off-Site Citation Radar (Reddit, GitHub, X, LinkedIn, G2)
parrotrank citations gaps --project <slug-or-id> --source reddit --min-score 65 --json

# Technical AEO Audit & Safe Local Repo Patches
parrotrank audit run --project <slug-or-id> --json
parrotrank audit apply-local --project <slug-or-id> --target . --dry-run --json

# Brand Memory & Comparison Pages (Human-in-the-Loop Approval Queue)
parrotrank memory list --project <slug-or-id> --json
parrotrank memory set --project <slug-or-id> --category proof_points --key traction --content "2K GitHub stars" --json
parrotrank page generate --project <slug-or-id> --competitor "RankSpot" --type comparison --json
parrotrank actions list --project <slug-or-id> --status pending_approval --json
```

> **Human-in-the-Loop Safety:** Queued PR actions can only be approved via a human browser session in `/app`. CLI/OAuth/API key tokens are rejected with HTTP `403` when calling `approve`.
