# Contributing to ParrotRank

Thank you for helping make **ParrotRank** better! Every contribution — bug fixes, grounded search adapters, documentation improvements, and agent integration guides — is welcome.

## Development Setup

1. Fork and clone the repository:
   ```bash
   git clone https://github.com/coduy96/parrotrank.git
   cd parrotrank
   pnpm install
   ```
2. Configure environment variables:
   ```bash
   cp .env.example .env
   ```
   Ensure PostgreSQL 16+ is running locally (`DATABASE_URL`), then run migrations:
   ```bash
   pnpm db:migrate
   ```
3. Run the verification suite **in order** (Turbo builds `.next/types` artifacts required by typecheck):
   ```bash
   pnpm turbo run build --ui=stream
   pnpm turbo run typecheck test --ui=stream
   ```

## Engineering Guidelines

- **Keep client/server boundaries clean:** `"use client"` modules in `apps/web` must import browser-safe config from `@parrotrank/core/config` rather than Node-only modules in `@parrotrank/core`.
- **Preserve SSRF & auth guarantees:** External domain fetches must go through `safePublicFetch`; agent tools and CLI/MCP flows must respect Human-in-the-Loop Approval Queue boundaries.
- **Keep PRs focused:** Write clear commit messages and test coverage (`node:test`) for new behavior.

## License

By contributing to ParrotRank, you agree that your contributions will be licensed under the repository's [AGPLv3 license](./LICENSE).
