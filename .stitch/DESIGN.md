---
name: IMS Enterprise Console
colors:
  surface: '#FFFFFF'
  surface-dim: '#ECEEF0'
  surface-bright: '#FFFFFF'
  surface-container-lowest: '#FFFFFF'
  surface-container-low: '#F4F5F6'
  surface-container: '#ECEEF0'
  surface-container-high: '#DDE0E3'
  surface-container-highest: '#C3C8CD'
  on-surface: '#15181B'
  on-surface-variant: '#464D54'
  inverse-surface: '#1E2226'
  inverse-on-surface: '#F3F4F5'
  outline: '#7C848C'
  outline-variant: '#DDE0E3'
  surface-tint: '#FFCB05'
  primary: '#FFCB05'
  on-primary: '#15181B'
  primary-container: '#FFF1B8'
  on-primary-container: '#15181B'
  inverse-primary: '#FFCB05'
  secondary: '#ECEEF0'
  on-secondary: '#15181B'
  secondary-container: '#ECEEF0'
  on-secondary-container: '#464D54'
  tertiary: '#0B5C94'
  on-tertiary: '#FFFFFF'
  tertiary-container: '#E1F0FA'
  on-tertiary-container: '#0B5C94'
  error: '#C81E1E'
  on-error: '#FFFFFF'
  error-container: '#FEE2E2'
  on-error-container: '#991B1B'
  background: '#F4F5F6'
  on-background: '#15181B'
  surface-variant: '#ECEEF0'
typography:
  display-lg:
    fontFamily: Overpass
    fontSize: 24px
    fontWeight: '600'
    lineHeight: 32px
    letterSpacing: -0.02em
  headline-md:
    fontFamily: Overpass
    fontSize: 20px
    fontWeight: '600'
    lineHeight: 28px
    letterSpacing: -0.015em
  title-sm:
    fontFamily: Overpass
    fontSize: 15px
    fontWeight: '600'
    lineHeight: 20px
    letterSpacing: '0'
  body-base:
    fontFamily: Overpass
    fontSize: 13px
    fontWeight: '400'
    lineHeight: 20px
    letterSpacing: '0'
  body-bold:
    fontFamily: Overpass
    fontSize: 13px
    fontWeight: '500'
    lineHeight: 20px
    letterSpacing: '0'
  label-caps:
    fontFamily: Overpass
    fontSize: 11px
    fontWeight: '600'
    lineHeight: 16px
    letterSpacing: 0.04em
  stat-lg:
    fontFamily: Overpass Mono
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

The default theme is named **Forklift Yellow**. Users of the tenant portal can select one of six other themes (see Section 2, Themes and Modes). Unless stated otherwise, the values in this document describe the default theme.

Forklift Yellow draws on warehouse equipment and safety signage: a charcoal navigation sidebar, safety-yellow primary actions, and blue links on a neutral gray canvas. The tenant portal (`@ims/client`) places white cards with hairline borders on a light canvas (`#F4F5F6`) so that dense tables, SKU codes, and KPI tiles remain readable.

The Platform Operator Console (`@ims/platform`) uses the dark mode of the same theme (`#121416` canvas, `#1B1E21` cards). A violet banner (`#6D28D9`) identifies privileged actions that affect customer tenants.

Color carries meaning. Yellow marks the primary action and the current location. Blue marks links, icons, and focus. Green, amber, red, and violet are reserved for status.

## 2. Color Palette & Roles

The source of truth for all theme values is `packages/ui/src/themes.css`. The file `packages/ui/src/styles.css` maps those values to Tailwind utilities. Components use semantic tokens and do not contain literal color values.

### Themes and Modes

| Theme | Identifier | Primary (light / dark) | Link (light / dark) | Sidebar (light / dark) | Interface font | Monospace font |
|---|---|---|---|---|---|---|
| Forklift Yellow (default) | `forklift` | `#FFCB05` / `#FFCB05` | `#0B5C94` / `#7CC0F0` | `#1E2226` / `#0C0E0F` | Overpass | Overpass Mono |
| Cobalt Ledger | `cobalt` | `#1D4ED8` / `#7AA7FF` | `#1D4ED8` / `#7AA7FF` | `#FFFFFF` / `#131C2E` | Inter | JetBrains Mono |
| Slate and Stock Green | `slate` | `#334155` / `#CBD5E1` | `#334155` / `#CBD5E1` | `#FFFFFF` / `#151C22` | Fira Sans | Fira Code |
| Navy and Signal Blue | `navy` | `#0F172A` / `#E2E8F0` | `#0369A1` / `#38BDF8` | `#FFFFFF` / `#101827` | Source Sans 3 (headings: Lexend) | Source Code Pro |
| Harbor Teal | `harbor` | `#0F6B70` / `#5CC8CC` | `#0F6B70` / `#5CC8CC` | `#0B3A40` / `#07282C` | IBM Plex Sans | IBM Plex Mono |
| Clear Sight | `clear-sight` | `#0A3FA8` / `#A8C7FF` | `#0A3FA8` / `#A8C7FF` | `#FFFFFF` / `#000000` | Atkinson Hyperlegible Next | Atkinson Hyperlegible Mono |
| Night Shift | `night-shift` | `#4A47B8` / `#A9A8F0` | `#4A47B8` / `#A9A8F0` | `#E9E9ED` / `#131315` | Public Sans | Roboto Mono |

- **Selection.** The `data-theme` attribute selects the theme and the `dark` class selects dark mode. Both are set on the `<html>` element. A nested element may set `data-theme` to display a different theme.
- **User controls.** Users select a theme and a mode (Light, Dark, or Match device) in Settings, Appearance. A button in the top bar switches between light and dark mode. On small screens, this control is in the account menu.
- **Storage.** Both choices are stored in the browser, not in the user account. The initial mode is light.
- **Printed documents.** Print previews always use the default theme in light mode.
- **Operator console.** `@ims/platform` always uses Forklift Yellow in dark mode and has no theme selector.
- **Adding a theme.** Define the complete token set for light and dark modes in `themes.css`, add the theme to `apps/client/lib/constants/themes.ts`, and load its fonts in `apps/client/lib/theme-fonts.ts`. The test in `apps/client/lib/__tests__/theme.test.tsx` verifies that every listed theme defines all tokens.

### Surface Hierarchy

| Level | Token | Light | Dark | Use |
|---|---|---|---|---|
| Canvas | `--background` | `#F4F5F6` | `#121416` | Page background |
| Surface | `--card` | `#FFFFFF` | `#1B1E21` | Cards, tables, inputs, top bar |
| Raised | `--popover` | `#FFFFFF` | `#24282C` | Menus, popovers |
| Muted | `--muted`, `--secondary` | `#ECEEF0` | `#2C3136` | Table headers, secondary buttons, hover fills |
| Border | `--border` | `#DDE0E3` | `#353B41` | Card borders and row separators |
| Strong border | `--border-strong` | `#C3C8CD` | `#4A525A` | Emphasized separators |
| Input border | `--input` | `#7C848C` | `#727C86` | Form control outlines |

In light mode, raised surfaces are separated from cards by a border and shadow. In dark mode, each raised level is lighter than the level below it.

### Sidebar

The `.ims-sidebar` class redefines the shared tokens for its contents, so standard utilities such as `bg-accent` and `text-foreground` adapt inside it. In the default theme, the sidebar is charcoal in both modes.

| Role | Light mode | Dark mode |
|---|---|---|
| Background | `#1E2226` | `#0C0E0F` |
| Text | `#C2C8CE` | `#B4BBC2` |
| Active item | `#15181B` on `#FFCB05` | `#15181B` on `#FFCB05` |

### Action, Link, and Accent

| Role | Token | Light | Dark |
|---|---|---|---|
| Primary action fill | `--primary` | `#FFCB05` | `#FFCB05` |
| Label on primary | `--primary-foreground` | `#15181B` | `#15181B` |
| Links, icons, active tabs | `--link` | `#0B5C94` | `#7CC0F0` |
| Focus ring | `--ring` | `#0B5C94` | `#FFCB05` |
| Selected row or menu item | `--accent` | `#FFF1B8` | `#3D3410` |
| Informational tint | `--brand-tint` | `#E1F0FA` | `#0C2F45` |
| Destructive action | `--destructive` | `#C81E1E` | `#F87171` |
| Chart series 1 | `--chart-1` | `#0B5C94` | `#7CC0F0` |
| Chart series 2 | `--chart-2` | `#946300` | `#FFCB05` |

**Yellow is a fill, never a text color on a light surface.** Yellow text on white has a contrast ratio of 1.52:1. For this reason, the Tailwind theme maps `text-primary`, `border-primary`, and `ring-primary` to the link blue. Only `bg-primary` produces yellow.

### Contrast Ratios

The minimum is 4.5:1 for text and 3:1 for control outlines, focus rings, and chart marks (WCAG 2.1 level AA). All themes meet these minimums in both modes. Clear Sight uses a higher minimum of 7:1 for text. The following table lists the values for the default theme.

| Pair | Minimum | Light | Dark |
|---|---|---|---|
| Body text on card | 4.5 | 17.82 | 15.20 |
| Secondary text on card | 4.5 | 8.57 | 8.63 |
| Secondary text on muted | 4.5 | 7.37 | 6.77 |
| Tertiary text on canvas | 4.5 | 5.76 | 7.31 |
| Label on primary button | 4.5 | 11.71 | 11.71 |
| Label on destructive button | 4.5 | 5.74 | 6.98 |
| Link on card | 4.5 | 7.06 | 8.50 |
| Link on canvas | 4.5 | 6.47 | 9.37 |
| Link on informational tint | 4.5 | 6.07 | 7.06 |
| Text on selected item | 4.5 | 15.72 | 9.85 |
| Input border on card | 3 | 3.79 | 3.94 |
| Focus ring on canvas | 3 | 6.47 | 12.13 |
| Chart series 1 on card | 3 | 7.06 | 8.50 |
| Chart series 2 on card | 3 | 5.19 | 11.00 |
| Sidebar text | 4.5 | 9.49 | 9.98 |
| Sidebar active item | 4.5 | 11.71 | 11.71 |

### Functional States

| State | Light (text on fill) | Dark (text on fill) | Use |
|---|---|---|---|
| Success | `#166534` on `#DCFCE7` | `#4ADE80` on `#052E16` | Completed receipts, healthy stock |
| Warning | `#92400E` on `#FEF3C7` | `#FBBF24` on `#451A03` | Low stock, pending approvals |
| Danger | `#991B1B` on `#FEE2E2` | `#F87171` on `#450A0A` | Validation errors, overdue orders |
| Violet | `#6D28D9` on `#EDE9FE` | `#C4B5FD` on `#2E1065` | Manufacturing and BOM states |

The warning color is close to the primary yellow. Status must therefore always include a text label, and primary yellow must not be used as a status color.

## 3. Typography Rules

### Font Pairing
- **Overpass** is used for headings, labels, and body text. Its letterforms derive from highway signage.
- **Overpass Mono** is used for SKUs, order references, quantities, and currency values.
- This pairing belongs to the default theme. The pairings for the other themes are listed in Section 2.
- Fonts are loaded through `next/font`. The tenant portal preloads only the default pairing. The browser downloads the other fonts when they are displayed.

### Hierarchy & Weights
- **Page Title (H1)**: `20px` on mobile scaling to `24px` (`sm:text-[24px]`), `font-semibold` (`600`), `tracking-tight`.
- **Card / Section Title**: `15px`, `font-semibold` (`600`), `leading-none`.
- **Body & Table Text**: `13px`, `font-normal` (`400`) or `font-medium` (`500`), antialiased.
- **Micro Labels & Validation**: `11px`–`12px`, `font-medium` or `font-semibold`.
- **Monospace Identifiers**: Used for SKUs, tenant slugs, sequences, currency/timezone pairs, and tabular KPI values.

### Spacing Principles
- Tight vertical rhythm (`space-y-6` between major page sections, `gap-3` to `gap-4` inside KPI grids) keeps operational data above the fold without feeling cramped.

## 4. Component Stylings

### Buttons
- Rounded `8px` (`rounded-[8px]`), `13px` medium text, `h-9 px-4 py-2` default sizing (`h-8` small, `h-7` xs, `h-10` large).
- Variants: `default` (yellow with near-black text), `outline` (card background with a `--border` outline), `secondary` (muted gray), `destructive` (`#C81E1E`), `destructive-outline`, `success`, `ghost`, and `link`.
- Focus ring: `focus-visible:ring-2 focus-visible:ring-ring/40`.

### Cards & Containers
- `rounded-[12px]`, `border border-border`, `bg-card`, `p-5` internal padding, flat elevation relying on crisp 1px borders rather than heavy drop shadows.
- KPI `StatTile` cards sit in responsive 2-column (mobile) to 4-column (desktop) grids.

### Navigation
- **Sidebar** (`AppShell`, `.ims-sidebar`): 240px wide, or 60px when collapsed. Every page that the user may open is listed under its group, and no group requires expansion. The groups are defined by `SIDEBAR_GROUPS` in `apps/client/lib/constants/navigation.ts`. The active item uses the sidebar accent fill. Search (`Ctrl K`, or `⌘ K` on a Mac) is at the top. Settings and the account menu are at the bottom.
- **Header**: 56px high. It contains the page title (the `h1` on list and settings pages), the Edit Mode switch, and the color mode, help, and notification controls. Pages must not repeat the title in their content.
- **Detail pages**: The header shows a link to the parent list followed by the record name. The page supplies the name through `useRecordTitle` in `apps/client/lib/record-title.ts`. The `h1` remains in the page content.
- **Edit Mode**: While Edit Mode is on, a 5px yellow and black safety stripe appears at the bottom edge of the header. The stripe is reserved for this state and has the same colors in every theme.
- **Small screens (below 1024px)**: The sidebar is replaced by a bottom navigation bar. The More button opens a sheet that lists all pages. The account menu moves to the header.
- `@ims/platform` uses a full-width top violet audit banner above a dark-themed operator console.

### Inputs & Forms
- `rounded-[8px]`, `h-10` on mobile / `h-9` on `sm:` (`13px` text), `1px` `--input` border on `--card` white background, `shadow-2xs`, blue focus ring (`ring-ring/20`), and crimson `aria-invalid` error state.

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
- Mobile-first: inputs and buttons enlarge slightly on touch viewports (`h-10` vs `h-9`), quick-action cards appear on `<md`, and the sidebar is replaced by a bottom navigation bar and a sheet that lists all pages.

## 6. Design System Notes for Stitch Generation

### Language to Use
- "Inventory console with a charcoal sidebar (`#1E2226`), neutral gray canvas (`#F4F5F6`), white bordered cards (`#FFFFFF` with `1px` `#DDE0E3` borders), safety-yellow (`#FFCB05`) primary buttons with near-black labels, blue (`#0B5C94`) links, monospace SKU/metric accents, `8px`–`12px` rounded corners, flat border-defined hierarchy."
- For platform admin screens: "Dark neutral operator console (`#121416` background, `#1B1E21` cards) with a top violet (`#6D28D9`) audit warning banner."

### Color References
- Canvas: `#F4F5F6` (light) / `#121416` (dark)
- Surface: `#FFFFFF` (light) / `#1B1E21` (dark)
- Primary yellow: `#FFCB05` (both modes), with `#15181B` labels
- Link blue: `#0B5C94` (light) / `#7CC0F0` (dark)
- Border: `#DDE0E3` (light) / `#353B41` (dark)
- Statuses: Success `#166534`/`#DCFCE7`, Warning `#92400E`/`#FEF3C7`, Danger `#991B1B`/`#FEE2E2`, Violet `#6D28D9`/`#EDE9FE`

### Component Prompts
- "Enterprise inventory dashboard with a collapsible charcoal left sidebar that lists every page and contains the search field, a header with the page title, 4-column KPI stat tiles with monospace values, and a bordered white data table with status pills."
- "Clean centered B2B login card on a `#F4F5F6` background with a safety-yellow 'Sign in' button, `8px` rounded inputs, and visible gray input borders."

### Incremental Iteration
- Keep elevations flat (hairline `1px` borders instead of heavy shadows), preserve `8px` radius on controls and `12px` radius on cards, and use semantic status pills sparingly for high signal-to-noise ratio.
