# QuantEdge — Accessibility Standard (WCAG 2.2 AA)

QuantEdge targets **WCAG 2.2 Level AA** conformance across core trading, research, and administration workflows.

## Verified Contrast Ratios (Computed Mathematically)

| Foreground Token | `#0B1220` (App) | `#0D1726` (Sidebar) | `#151F30` (Card) | `#1C2A3E` (Surface-2) | AA Normal (4.5:1) |
| --- | --- | --- | --- | --- | --- |
| Primary Text `#F3F6FC` | **17.30:1** | **16.61:1** | **15.27:1** | **13.38:1** | PASS |
| Secondary Text `#A7B7C9` | **9.15:1** | **8.79:1** | **8.08:1** | **7.08:1** | PASS |
| Muted Text `#8FA3BC` *(upgraded)* | **7.25:1** | **6.97:1** | **6.40:1** | **5.61:1** | PASS |
| ~~Old Muted `#72839A`~~ *(replaced)* | 4.84:1 | 4.65:1 | *4.27:1* | *3.74:1* | *FAIL* |
| Primary Accent `#55D6C2` | **10.51:1** | **10.09:1** | **9.27:1** | **8.13:1** | PASS |
| Secondary Accent `#7194FF` | **6.58:1** | **6.32:1** | **5.81:1** | **5.09:1** | PASS |
| Positive `#32C48D` | **8.40:1** | **8.06:1** | **7.41:1** | **6.49:1** | PASS |
| Negative `#EF6464` | **5.95:1** | **5.72:1** | **5.26:1** | **4.60:1** | PASS |
| Warning `#E9B45B` | **9.94:1** | **9.54:1** | **8.77:1** | **7.69:1** | PASS |
| Info `#5C9DED` | **6.69:1** | **6.42:1** | **5.90:1** | **5.17:1** | PASS |
| Primary CTA (`#04211D` on `#55D6C2`) | — | — | — | **9.50:1** | PASS |

## Implemented WCAG 2.2 AA Controls
- **2.4.1 Bypass Blocks:** Keyboard-only `"Skip to main content"` link in `(dashboard)/layout.tsx` targeting `<main id="main-content" tabIndex={-1}>`.
- **2.4.7 Focus Visible:** Global `:focus-visible` outline (`2px solid var(--ring)`, `2px` offset) using high-contrast `#55D6C2`.
- **2.5.8 Target Size (Minimum):** Quick-quantity chips (`min-h-6 min-w-8`), pagination buttons (`min-h-7`), standard controls (`h-8`).
- **2.5.7 Dragging Movements Alternative:** Strategy Builder condition rows include explicit keyboard **Move Up** / **Move Down** icon buttons with descriptive `aria-label` attributes.
- **2.3.3 Reduced Motion:** Respects both OS `@media (prefers-reduced-motion: reduce)` and the in-app Settings toggle (`.reduce-motion`).
- **1.4.1 Use of Color:** Gains/losses pair `#32C48D`/`#EF6464` with explicit `+`/`−` signs and directional arrows; chart series include solid vs dashed line styles + inline text legends.
- **4.1.2 Name, Role, Value:** `DataTable` sets `aria-sort` on sortable columns; clickable rows support `tabIndex={0}`, `Enter`, and `Space`; icon-only buttons carry `aria-label`.
- **3.3.1 Error Identification:** Strategy Builder displays live `role="alert"` risk/reward warnings; order rejections show explicit human-readable reasons.

## Keyboard Shortcuts
- `Ctrl / ⌘ + K` — Open global search overlay (`SearchDialog`)
- `Ctrl / ⌘ + B` — Collapse / expand left sidebar
- `Escape` — Close dialogs, popovers, search, or `GuideDrawer`

## Honest Conformance Statement
QuantEdge implements the controls above across core code and tokens, but **full WCAG 2.2 AA certification requires automated `@axe-core/playwright` CI scans plus manual NVDA/VoiceOver screen-reader testing** planned in Week 4 of [ONE_MONTH_PRODUCTION_ROADMAP.md](file:///C:/Users/jayan/Projects/QuantEdge/docs/ONE_MONTH_PRODUCTION_ROADMAP.md).
