# ParrotRank Brand Design System

## Core Identity (Obsidian Dark + Parrot Green — Derived from Logo)
- **Font Family:** Geometric Sans-serif — `Geist` (`--font-geist-sans`) & `Geist Mono` (`--font-geist-mono`) via `next/font/google`.
- **Wordmark Typography:** Semi-bold / Bold (`font-semibold` / `font-bold`), tight letter-spacing (`tracking-[-0.035em]`).
  - **Parrot:** Crisp White (`#FAFAFA`)
  - **Rank:** Parrot Green (`#82E838`, `--color-primary`)

## Color Palette (Obsidian Black Mode + Parrot Logo Green Primary)
- **Canvas Background:** `#09090B` (`--color-canvas`)
- **Recessed Surface / Inputs / Code / Sidebar:** `#050507` (`--color-recessed`)
- **Card / Panel Surface:** `#111114` (`--color-surface`)
- **Elevated / Hover Surface:** `#18181C` (`--color-elevated`)
- **Structural Hairline Border:** `#232329` / `rgba(255,255,255,0.08)` (`--color-border`)
- **Strong Interactive Border:** `#32323A` / `rgba(255,255,255,0.16)` (`--color-border-strong`)
- **Primary Text (Ink):** `#FAFAFA` (`--color-ink`)
- **Secondary Text (Muted):** `#A1A1AA` (`--color-ink-muted`)
- **Tertiary / Metadata Text (Subtle):** `#71717A` (`--color-ink-subtle`)
- **Primary Brand Accent (Parrot Logo Green):**
  - Base / Primary CTA / Charts / Active States: `#82E838` (`--color-primary`)
  - Hover Highlight: `#99F254` (`--color-primary-hover`)
  - Deep Parrot Wing Emerald (gradients/spotlights): `#30C048` (`--color-primary-deep`)
  - Primary Button Text: `#09090B` (`--color-primary-ink`, ~12.7:1 WCAG AAA contrast)
- **Semantic Status Only (Low-Saturation, Never Decorative):**
  - Pass / Live: `#34D399` (`--color-signal-emerald`)
  - Pending / Caution: `#FBBF24` (`--color-signal-amber`)
  - Error / Blocked: `#F87171` (`--color-signal-red`)

## Assets
- Transparent Square Mark: `apps/web/public/brand/logo-mark.png` (512×512)
- Full Horizontal Lockup: `apps/web/public/brand/logo-full.png` (1024×334)
- App Router Favicon: `apps/web/src/app/icon.png` (192×192)
- Reusable Component: `apps/web/src/components/brand-logo.tsx`
