# QuantEdge — Design Tokens Reference

All tokens are centralized in [globals.css](file:///C:/Users/jayan/Projects/QuantEdge/frontend/src/app/globals.css) and mapped into Tailwind v4 `@theme inline`.

## Color Palette

| Semantic Role | CSS Variable | Hex | Usage |
| --- | --- | --- | --- |
| Application Background | `--qe-app` | `#0B1220` | Primary viewport background, `themeColor` |
| Sidebar Surface | `--qe-sidebar` | `#0D1726` | Left navigation rail, sticky header |
| Primary Surface (Card) | `--qe-surface` | `#151F30` | Cards, panels, tables |
| Secondary Surface | `--qe-surface-2` | `#1C2A3E` | Active nav rows, inputs, table headers, popovers |
| Elevated Surface | `--qe-elevated` | `#23344D` | Hover highlights, elevated overlays |
| Primary Accent | `--qe-brand` | `#55D6C2` | Primary CTAs, active indicators, equity curve |
| Secondary Accent | `--qe-secondary-accent` | `#7194FF` | Benchmark lines, secondary highlights |
| Positive | `--qe-positive` | `#32C48D` | Gains, profitable trades, `OPERATIONAL` badges |
| Negative | `--qe-negative` | `#EF6464` | Losses, drawdowns, Kill Switch, rejections |
| Warning | `--qe-warning` | `#E9B45B` | Simulated warnings, overfitting alerts |
| Information | `--qe-info` | `#5C9DED` | Informational states, analytical badges |
| Primary Text | `--qe-text` | `#F3F6FC` | Headings, KPI values, active labels |
| Secondary Text | `--qe-text-secondary` | `#A7B7C9` | Body copy, descriptions |
| Muted Text | `--qe-text-muted` | `#8FA3BC` | Eyebrows, subtle labels (WCAG AA compliant) |
| Border | `--qe-border` | `#28364A` | Hairlines, dividers, chart gridlines |

## Typography Scale
- **UI Font:** `Inter` (`--font-inter`)
- **Monospace / IDs / Code:** `JetBrains Mono` (`--font-jetbrains-mono`)
- **Financial Numerals:** `.num` (`font-variant-numeric: tabular-nums; font-feature-settings: "tnum";`)

| Token | Size | Typical Usage |
| --- | --- | --- |
| `--text-page-title` | `1.5rem` (24px–30px responsive) | `PageHeader` `<h1>` |
| `--text-section-title` | `1rem` (16px) | `CardTitle`, section headers |
| `--text-kpi` | `1.5rem` (24px) | `MetricCard` primary value |
| `--text-body` | `0.875rem` (14px) | Descriptions, prose |
| `--text-label` | `0.75rem` (12px) | Form labels, table cells |

## Spacing & Density (4px Grid)
- Tokens: `--space-1` (`4px`), `--space-2` (`8px`), `--space-3` (`12px`), `--space-4` (`16px`), `--space-5` (`20px`), `--space-6` (`24px`), `--space-8` (`32px`).
- Density modes (`data-density`):
  - **Comfortable (default):** `--panel-pad: 1rem`, `--cell-py: 0.55rem`
  - **Compact:** `--panel-pad: 0.75rem`, `--cell-py: 0.35rem`

## Radius & Borders
- Base `--radius: 0.5rem` (`8px`).
- Cards/panels: `rounded-lg` (`8px`) or `rounded-xl` (`10px`) with `1px` `#28364A` border and subtle inset highlight.
- Controls/inputs/buttons: `6px–8px` radius.
