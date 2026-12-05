# ParrotRank Brand Design System

## Core Identity (Obsidian Monochrome — Polar.sh × Resend.com Craft)
- **Font Family:** Geometric Sans-serif — `Geist` (`--font-geist-sans`) & `Geist Mono` (`--font-geist-mono`) via `next/font/google`.
- **Wordmark Typography:** Semi-bold / Bold (`font-semibold` / `font-bold`), tight letter-spacing (`tracking-[-0.035em]`).
  - **Parrot:** Crisp White (`#FAFAFA`)
  - **Rank:** Neutral Silver (`#A1A1AA`)

## Color Palette (Obsidian Monochrome + Restrained Semantic Signals)
- **Canvas Background:** `#09090B` (`--color-canvas`)
- **Recessed Surface / Inputs / Code / Sidebar:** `#050507` (`--color-recessed`)
- **Card / Panel Surface:** `#111114` (`--color-surface`)
- **Elevated / Hover Surface:** `#18181C` (`--color-elevated`)
- **Structural Hairline Border:** `#232329` / `rgba(255,255,255,0.08)` (`--color-border`)
- **Strong Interactive Border:** `#32323A` / `rgba(255,255,255,0.16)` (`--color-border-strong`)
- **Primary Text (Ink):** `#FAFAFA` (`--color-ink`)
- **Secondary Text (Muted):** `#A1A1AA` (`--color-ink-muted`)
- **Tertiary / Metadata Text (Subtle):** `#71717A` (`--color-ink-subtle`)
- **Primary CTA:** High-Contrast White (`#FAFAFA` background, `#09090B` text)
- **Semantic Status Only (Low-Saturation, Never Decorative):**
  - Pass / Live: `#34D399` (`--color-signal-emerald`)
  - Pending / Caution: `#FBBF24` (`--color-signal-amber`)
  - Error / Blocked: `#F87171` (`--color-signal-red`)

## Assets
- Transparent Square Mark: `apps/web/public/brand/logo-mark.png` (512×512)
- Full Horizontal Lockup: `apps/web/public/brand/logo-full.png` (1024×334)
- App Router Favicon: `apps/web/src/app/icon.png` (192×192)
- Reusable Component: `apps/web/src/components/brand-logo.tsx`
