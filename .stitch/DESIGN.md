---
name: IMS Enterprise Console
colors:
  surface: '#FFFFFF'
  surface-dim: '#F4F4F5'
  surface-bright: '#FFFFFF'
  surface-container-lowest: '#FFFFFF'
  surface-container-low: '#F7F7F8'
  surface-container: '#F4F4F5'
  surface-container-high: '#E4E4E7'
  surface-container-highest: '#D4D4D8'
  on-surface: '#18181B'
  on-surface-variant: '#52525B'
  inverse-surface: '#0F172A'
  inverse-on-surface: '#F8FAFC'
  outline: '#D4D4D8'
  outline-variant: '#E4E4E7'
  surface-tint: '#1D4ED8'
  primary: '#1D4ED8'
  on-primary: '#FFFFFF'
  primary-container: '#EEF2FF'
  on-primary-container: '#1E40AF'
  inverse-primary: '#3B82F6'
  secondary: '#F4F4F5'
  on-secondary: '#18181B'
  secondary-container: '#F4F4F5'
  on-secondary-container: '#52525B'
  tertiary: '#6D28D9'
  on-tertiary: '#FFFFFF'
  tertiary-container: '#EDE9FE'
  on-tertiary-container: '#6D28D9'
  error: '#DC2626'
  on-error: '#FFFFFF'
  error-container: '#FEE2E2'
  on-error-container: '#991B1B'
  background: '#F7F7F8'
  on-background: '#18181B'
  surface-variant: '#E4E4E7'
typography:
  display-lg:
    fontFamily: Inter
    fontSize: 24px
    fontWeight: '600'
    lineHeight: 32px
    letterSpacing: -0.02em
  headline-md:
    fontFamily: Inter
    fontSize: 20px
    fontWeight: '600'
    lineHeight: 28px
    letterSpacing: -0.015em
  title-sm:
    fontFamily: Inter
    fontSize: 15px
    fontWeight: '600'
    lineHeight: 20px
    letterSpacing: '0'
  body-base:
    fontFamily: Inter
    fontSize: 13px
    fontWeight: '400'
    lineHeight: 20px
    letterSpacing: '0'
  body-bold:
    fontFamily: Inter
    fontSize: 13px
    fontWeight: '500'
    lineHeight: 20px
    letterSpacing: '0'
  label-caps:
    fontFamily: Inter
    fontSize: 11px
    fontWeight: '600'
    lineHeight: 16px
    letterSpacing: 0.04em
  stat-lg:
    fontFamily: ui-monospace
    fontSize: 20px
    fontWeight: '600'
    lineHeight: 28px
    letterSpacing: -0.02em
rounded:
  sm: 0.375rem
  DEFAULT: 0.5rem
  md: 0.5rem
  lg: 0.625rem
  xl: 0.75rem
  full: 9999px
spacing:
  unit: 4px
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 32px
---

# Design System: IMS Enterprise Console

## 1. Visual Theme & Atmosphere

IMS Enterprise Console is a high-clarity, precision-oriented B2B SaaS interface built for multi-tenant inventory, warehouse, purchasing, sales, and manufacturing operations. The tenant portal (`@ims/client`) uses a crisp neutral-cool light canvas (`#F7F7F8`) paired with pure white elevated cards (`#FFFFFF`) and hairline zinc borders (`#E4E4E7`), creating an airy, scannable workspace where dense operational tables, SKU codes, and KPI tiles remain effortless to read.

In contrast, the Platform Operator Console (`@ims/platform`) adopts a dark slate mode (`#020617` canvas, `#0F172A` surfaces) crowned by a royal violet warning banner (`#6D28D9`) to visually signal privileged cross-tenant administrative actions. Across both modes, interactive focus is anchored by a confident cobalt blue (`#1D4ED8` light / `#2563EB` dark) and restrained `8px`–`12px` corner radii.

## 2. Color Palette & Roles

### Primary Foundation
- **Neutral Canvas Gray** (`#F7F7F8`) — Primary light-mode application background (`--background`, `--bg-canvas`).
- **Pure Surface White** (`#FFFFFF`) — Elevated cards, modals, popovers, and form inputs (`--card`, `--popover`).
- **Soft Zinc Wash** (`#F4F4F5`) — Secondary button fills, muted table headers, and subtle hover surfaces (`--secondary`, `--muted`).
- **Hairline Zinc Border** (`#E4E4E7`) — Standard 1px container, card, and input borders (`--border`, `--input`).
- **Midnight Slate** (`#020617`) & **Deep Navy Surface** (`#0F172A`) — Dark-mode canvas and card surfaces for `@ims/platform`.

### Accent & Interactive
- **Precision Cobalt Blue** (`#1D4ED8`) — Primary CTA buttons, active navigation states, focus rings, and links (`--primary`, `--ring`).
- **Deep Cobalt Hover** (`#1E40AF`) — Hover state for primary brand actions (`--brand-primary-hover`).
- **Ice Indigo Tint** (`#EEF2FF`) — Active navigation pill background and brand highlight tint (`--accent`, `--brand-tint`).
- **Platform Operator Violet** (`#6D28D9`) — Top operator warning banner (`--platform-banner-bg`) and violet status accents.

### Typography & Text Hierarchy
- **Charcoal Ink** (`#18181B`) — Primary headings, table values, and body copy (`--foreground`, `--text-primary`).
- **Muted Slate Gray** (`#52525B`) — Secondary labels, descriptions, and form hints (`--muted-foreground`, `--text-secondary`).
- **Subtle Zinc Gray** (`#63636B`) — Tertiary captions and metadata (`--text-muted`).

### Functional States
- **Success Emerald** (`#DCFCE7` bg / `#166534` fg / `#BBF7D0` border) — Active subscriptions, completed receipts, healthy stock.
- **Warning Amber** (`#FEF3C7` bg / `#92400E` fg / `#FDE68A` border) — Low stock alerts, pending approvals.
- **Danger Crimson** (`#FEE2E2` bg / `#991B1B` fg / `#FECACA` border) — Destructive actions (`#DC2626`), validation errors, overdue orders.
- **Violet Info** (`#EDE9FE` bg / `#6D28D9` fg / `#DDD6FE` border) — Manufacturing/BOM states and platform notices.

## 3. Typography Rules

### Hierarchy & Weights
- **Page Title (H1)**: `20px` on mobile scaling to `24px` (`sm:text-[24px]`), `font-semibold` (`600`), `tracking-tight`, Charcoal Ink.
- **Card / Section Title**: `15px`, `font-semibold` (`600`), `leading-none`.
- **Body & Table Text**: `13px`, `font-normal` (`400`) or `font-medium` (`500`), antialiased with OpenType contextual alternates (`cv02`, `cv03`, `cv04`, `cv11`).
- **Micro Labels & Validation**: `11px`–`12px`, `font-medium` or `font-semibold`.
- **Monospace Identifiers**: Used for SKUs, tenant slugs, sequences, currency/timezone pairs, and tabular KPI values.

### Spacing Principles
- Tight vertical rhythm (`space-y-6` between major page sections, `gap-3` to `gap-4` inside KPI grids) keeps operational data above the fold without feeling cramped.

## 4. Component Stylings

### Buttons
- Rounded `8px` (`rounded-[8px]`), `13px` medium text, `h-9 px-4 py-2` default sizing (`h-8` small, `h-7` xs, `h-10` large).
- Variants: `default` (Cobalt Blue with white text), `outline` (white card bg with `#E4E4E7` border), `secondary` (Soft Zinc Wash), `destructive` (`#DC2626`), `destructive-outline`, `success`, `ghost`, and `link`.
- Focus ring: `focus-visible:ring-2 focus-visible:ring-ring/40`.

### Cards & Containers
- `rounded-[12px]`, `border border-border`, `bg-card`, `p-5` internal padding, flat elevation relying on crisp 1px borders rather than heavy drop shadows.
- KPI `StatTile` cards sit in responsive 2-column (mobile) to 4-column (desktop) grids.

### Navigation
- Collapsible left sidebar (`AppShell`) with grouped domain navigation (Catalog, Inventory, Commercial, Manufacturing, Settings), command palette trigger (`⌘K`), and responsive mobile slide-over `Sheet` drawer.
- `@ims/platform` uses a full-width top violet audit banner above a dark-themed operator console.

### Inputs & Forms
- `rounded-[8px]`, `h-10` on mobile / `h-9` on `sm:` (`13px` text), `1px` `--input` border on `--card` white background, `shadow-2xs`, cobalt focus ring (`ring-ring/20`), and crimson `aria-invalid` error state.

### Domain-Specific Components
- **AuthCardLayout**: Centered clean authentication card with icon badge, title, subtitle, inline error alert, and dev-mode quick-fill credentials panel.
- **DataTable & ListToolbar**: Filter-chip bar, search input, sortable columns, and responsive sub-tables for line items (POs, SOs, BOMs).

## 5. Layout Principles

### Grid & Structure
- Responsive CSS Grid (`grid-cols-2 lg:grid-cols-4` for KPIs) inside a persistent sidebar + fluid main content shell.
- Breakpoints follow standard Tailwind v4 (`sm: 640px`, `md: 768px`, `lg: 1024px`, `xl: 1280px`).

### Whitespace Strategy
- `4px` base unit; `16px`–`24px` (`gap-4`, `space-y-6`) section spacing; `20px` (`p-5`) card padding.

### Alignment & Visual Balance
- Left-aligned headers and data tables with right-aligned action buttons and status badges (`StatusBadge`).

### Responsive Behavior & Touch
- Mobile-first: inputs and buttons enlarge slightly on touch viewports (`h-10` vs `h-9`), quick-action cards appear on `<md`, and sidebar collapses into a slide-over sheet.

## 6. Design System Notes for Stitch Generation

### Language to Use
- "Clean, high-clarity enterprise SaaS inventory console, neutral cool-gray canvas (`#F7F7F8`), crisp white bordered cards (`#FFFFFF` with `1px` `#E4E4E7` hairline borders), precision cobalt blue (`#1D4ED8`) primary actions, monospace SKU/metric accents, `8px`–`12px` rounded corners, flat border-defined hierarchy."
- For platform admin screens: "Dark slate operator console (`#020617` background, `#0F172A` cards) with a top royal violet (`#6D28D9`) audit warning banner."

### Color References
- Canvas: `#F7F7F8` (light) / `#020617` (dark)
- Surface: `#FFFFFF` (light) / `#0F172A` (dark)
- Primary Cobalt: `#1D4ED8` (light) / `#2563EB` (dark)
- Border: `#E4E4E7` (light) / `#1E293B` (dark)
- Statuses: Success `#166534`/`#DCFCE7`, Warning `#92400E`/`#FEF3C7`, Danger `#991B1B`/`#FEE2E2`, Violet `#6D28D9`/`#EDE9FE`

### Component Prompts
- "Enterprise inventory dashboard with collapsible left sidebar, top search bar, 4-column KPI stat tiles with monospace values, and a bordered white data table with status pills."
- "Clean centered B2B login card on `#F7F7F8` background with cobalt blue primary 'Sign in' button, `8px` rounded inputs, and subtle zinc borders."

### Incremental Iteration
- Keep elevations flat (hairline `1px` borders instead of heavy shadows), preserve `8px` radius on controls and `12px` radius on cards, and use semantic status pills sparingly for high signal-to-noise ratio.
