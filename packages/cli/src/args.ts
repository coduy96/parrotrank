export interface ParsedArgs {
  positionals: string[];
  flags: Record<string, string | boolean>;
}

export function parseCliArgs(argv: string[]): ParsedArgs {
  const positionals: string[] = [];
  const flags: Record<string, string | boolean> = {};

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i] ?? "";
    if (token === "-h" || token === "--help") {
      flags.help = true;
      continue;
    }
    if (token.startsWith("--")) {
      const stripped = token.slice(2);
      const eqIdx = stripped.indexOf("=");
      if (eqIdx !== -1) {
        flags[stripped.slice(0, eqIdx)] = stripped.slice(eqIdx + 1);
      } else {
        const next = argv[i + 1];
        if (next && !next.startsWith("-")) {
          flags[stripped] = next;
          i += 1;
        } else {
          flags[stripped] = true;
        }
      }
    } else {
      positionals.push(token);
    }
  }

  return { positionals, flags };
}

export function getStringFlag(
  flags: Record<string, string | boolean>,
  name: string
): string | undefined {
  const val = flags[name];
  return typeof val === "string" ? val : undefined;
}

export function getBoolFlag(
  flags: Record<string, string | boolean>,
  name: string
): boolean {
  return flags[name] === true || flags[name] === "true";
}

export const CLI_HELP_TEXT = `
ParrotRank CLI — Agent-first AI Search Visibility & SEO Engine

USAGE:
  parrotrank <command> <subcommand> [flags]

AUTHENTICATION (Tokens never enter LLM context):
  parrotrank auth login [--api-url https://parrotrank.com]
  parrotrank auth status [--json]
  parrotrank auth logout

PROJECTS:
  parrotrank projects list [--json]
  parrotrank projects create --name "Acme" --domain "acme.io" [--brand "Acme"] [--json]

AI VISIBILITY & SHARE-OF-VOICE:
  parrotrank visibility summary --project <slug-or-id> [--days 30] [--json]
  parrotrank visibility sweep --project <slug-or-id> [--json]

OFF-SITE CITATION RADAR:
  parrotrank citations gaps --project <slug-or-id> [--source reddit|github|x|linkedin] [--min-score 65] [--json]

TECHNICAL AEO AUDIT & LOCAL PATCHES:
  parrotrank audit run --project <slug-or-id> [--json]
  parrotrank audit apply-local --project <slug-or-id> [--target .] [--dry-run] [--json]

BRAND MEMORY:
  parrotrank memory list --project <slug-or-id> [--json]
  parrotrank memory set --project <slug-or-id> --category <voice|positioning|proof_points|winning_format|do_not_say> --key <k> --content <text> [--json]

COMPARISON PAGES & APPROVAL QUEUE:
  parrotrank page generate --project <slug-or-id> --competitor "RankSpot" [--type comparison|alternative] [--json]
  parrotrank actions list --project <slug-or-id> [--status pending_approval] [--json]
  parrotrank actions approve|reject  (Human-in-the-Loop only: review & approve/reject queued PRs via the web dashboard at /app; CLI/OAuth/API key tokens are rejected with 403)

GLOBAL FLAGS:
  --api-url <url>   Override ParrotRank API base URL (or set PARROTRANK_API_URL)
  --json            Output machine-readable JSON (recommended for AI agents)
  --help, -h        Show help
`.trim();
