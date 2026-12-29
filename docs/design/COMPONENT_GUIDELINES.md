# QuantEdge — Component Guidelines

## Shared Primitives (`frontend/src/components/`)

### `PageHeader` (`layout/page-header.tsx`)
Every page opens with: `<h1>` title, 1-line description explaining purpose, provenance/mode `StatusBadge`, and right-aligned primary/secondary actions.

### `MetricCard` (`shared/metric-card.tsx`)
- Label (`12px` muted), primary tabular value (`24px` semibold `.num`), optional delta with directional arrow (`ArrowUpRight`/`ArrowDownRight` — never color alone), and short supporting sublabel.
- Limit top KPI rows to **4–5 cards** (Miller's Law) to avoid wrapping/truncation on laptop screens.

### `StatusBadge` (`shared/status-badge.tsx`)
Semantic tones: `positive`, `negative`, `warning`, `info`, `brand`, `neutral`. Always pair status dots with clear text labels.

### `DataTable` (`tables/data-table.tsx`)
- Built on `@tanstack/react-table` v8 with `aria-sort` headers, keyboard-accessible clickable rows (`tabIndex`, `Enter`/`Space`), built-in pagination (`pageSize = 15`), `isLoading` skeleton, and `EmptyState`.
- **Alignment rule:** Text left-aligned; numerical/currency/percentage columns right-aligned with `.num`.

### `ChartContainer` (`shared/chart-container.tsx`)
Standard institutional wrapper providing Title, Description, Provenance `StatusBadge`, Date Range chip, inline non-hover `legend`, `LoadingState`, and `EmptyState`.

### `GuideDrawer` (`layout/guide-drawer.tsx`)
Right-hand slide-out Sheet offering **This Screen** (step-by-step instructions, mode-specific tip, pro tips, next steps) and **Platform Playbook** (3 persona tracks).

### System States (`shared/states.tsx`)
- **`LoadingState`**: Skeleton rows sized to match final content (prevents layout shift).
- **`EmptyState`**: Dashed border container with icon, concise title, reason, and 1 actionable CTA (e.g., *"Open Execution Center"*).
- **`ErrorState`**: High-contrast negative outline with actionable retry trigger.

### Buttons & Inputs
- Minimum target size **24×24px** (`min-h-6`) on compact chips; standard buttons `32px` (`h-8`), inputs `32px` (`h-8`).
- Use `variant="destructive"` strictly for irreversible or high-impact actions (Kill Switch, Account Reset, Delete).
