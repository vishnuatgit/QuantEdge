# QuantEdge — Complete UI/UX Design Audit

**Date:** 2026-12-29 · **Scope:** All 26 dashboard routes, shared components, charts, tables, forms & design tokens (`frontend/src/`).

---

## Audit Findings & Remediation Summary

| # | Issue Identified | Usability Impact | Principle Violated | Fix Implemented | Affected Files |
| --- | --- | --- | --- | --- | --- |
| 1 | **Muted text `#72839A` failed WCAG 2.2 AA contrast** (`3.74:1` on `#1C2A3E`, `4.27:1` on `#151F30`) | Subtle labels, table headers, and chart axis ticks strained readability during long research sessions | WCAG 2.2 AA (1.4.3), Aesthetic-Usability | Elevated `--qe-text-muted` to `#8FA3BC` (`5.61:1` on `#1C2A3E`, `6.40:1` on `#151F30`) and chart ticks to `#93A7C0` | `globals.css`, chart components |
| 2 | **Legacy Phase-1 hex drift across charts & meta** (`#54d6c4`, `#f16c75`, `#27364b`, `#0b1020`, `#7194ff` aliased as `--qe-info`) | Inconsistent visual language across modules and inaccurate semantic meaning | Consistency & Standards (Nielsen #4), Prägnanz | Aligned all tokens to canonical palette (`#0B1220`, `#151F30`, `#1C2A3E`, `#55D6C2`, `#7194FF`, `#32C48D`, `#EF6464`, `#E9B45B`, `#5C9DED`, `#28364A`) | `globals.css`, `layout.tsx`, `equity-curve-chart.tsx`, `drawdown-chart.tsx`, `performance-chart.tsx` |
| 3 | **Charts relied on hover tooltips alone for series identity** | Users scanning static screenshots, touch devices, or printed reports could not distinguish Portfolio vs NIFTY 50 without hovering | Recognition Rather Than Recall (Nielsen #6), Non-hover rule | Added inline legend above `EquityCurveChart` and reusable `ChartContainer` wrapper with title, source badge, date range, and empty/loading states | `equity-curve-chart.tsx`, `chart-container.tsx` |
| 4 | **No keyboard Skip-to-Content link** | Keyboard users had to tab through the entire sidebar & top bar on every page load | WCAG 2.2 AA (2.4.1 Bypass Blocks) | Added `sr-only focus:not-sr-only` Skip to main content link targeting `#main-content` | `(dashboard)/layout.tsx` |
| 5 | **`DataTable` lacked `aria-sort`, keyboard row activation & pagination** | Screen readers could not announce sort state; long tables forced excessive vertical scroll; clickable rows excluded keyboard users | WCAG 2.2 AA (2.1.1, 4.1.2), Miller's Law | Added `aria-sort`, `tabIndex`/`Enter`/`Space` row activation, built-in pagination (`pageSize=15`), and `isLoading` skeleton support | `components/tables/data-table.tsx` |
| 6 | **Paper orders & Kill Switch executed on single click without confirmation** | High-impact trading mistakes or accidental halt of strategy routing | Error Prevention (Nielsen #5), Peak-End Rule | Added **Preview Simulated Paper Order** modal and **Activate Emergency Kill Switch** confirmation dialog | `execution/page.tsx` |
| 7 | **Quick-quantity chip buttons undersized (< 24px height)** | Mis-clicks on touch/laptop trackpads | Fitts's Law, WCAG 2.2 AA (2.5.8 Target Size) | Increased chip buttons to `min-h-6 min-w-8` (`24×32px` minimum) | `execution/page.tsx` |
| 8 | **Strategy Builder lacked step orientation, keyboard condition reordering & live R:R warning** | Beginners could lose track of build progress or accidentally save SL ≥ TP | Visibility of System Status (Nielsen #1), Error Prevention, WCAG 2.5.7 | Added 5-step progress indicator, keyboard Move Up/Down buttons with `aria-label`, and live R:R validation banner | `strategy-lab/page.tsx` |
| 9 | **Stale "Phase 1" & "visual only" copy in UI** | Confused users since backend persistence and live APIs are active | Match Between System & Real World (Nielsen #2) | Updated Market Sessions popover footer & Strategy Lab spec card description to match live state | `app-header.tsx`, `strategy-lab/page.tsx` |
| 10 | **Missing OS-level `prefers-reduced-motion` CSS rule** | Motion reduction only worked if toggled manually in Settings | WCAG 2.2 AA (2.3.3), User Control | Added `@media (prefers-reduced-motion: reduce)` rule in `globals.css` | `globals.css` |

## Remaining Backlog (Planned Post-Demo)
- Integrate automated `@axe-core/playwright` audit across all 26 routes in GitHub Actions CI.
- Migrate remaining inline `<table>` views (`/markets`, `/watchlists`, `/algorithms`) onto shared `DataTable` for uniform pagination & sort states.
- Conduct screen-reader testing pass (NVDA / VoiceOver) during Month-1 production hardening.
