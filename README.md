# QuantEdge

**Think Quantitatively. Trade Systematically.**

QuantEdge is an institutional-grade algorithmic trading research and portfolio intelligence platform designed to unify market intelligence, quantitative research, systematic strategy design, backtesting, portfolio management, risk analytics and paper execution monitoring.

> **Phase 1 Status:** This branch contains the **Frontend Interactive Prototype**. All market prices, portfolio holdings, orders, backtest outputs and telemetry are **fictional demonstration data (DEMO / SIMULATED)**. No live market feeds, brokerage APIs, database persistence or real trading execution are implemented in this phase.

---

## Product Vision

QuantEdge aims to bring ten core quantitative workflows into one cohesive institutional terminal:

1. Market Intelligence
2. Quantitative Research
3. Strategy Development
4. Backtesting
5. Portfolio Management
6. Risk Analytics
7. Paper Trading
8. Execution Monitoring
9. Performance Attribution
10. Trading Operations

---

## Screenshots

> *Screenshots will be added after visual design review of the Phase 1 prototype.*

- **Command Center** — Portfolio equity curve, KPI summary, allocation, strategy attribution, risk overview and activity feed.
- **Markets & Watchlists** — 8-asset-class market monitor with detail charts and custom local watchlists.
- **Strategy Lab & Backtesting Studio** — Visual condition builder (`IF / AND / OR / THEN`) and demonstration tearsheet analytics.
- **Portfolio, Risk & Performance** — Positions, read-only order blotter, VaR/CVaR, correlation heatmap and monthly return matrices.

---

## Key Features (Phase 1 Prototype)

- **Persistent Institutional Shell** — Collapsible left sidebar with 5 navigation groups, workspace switcher, breadcrumbs, global `⌘K / Ctrl+K` command search overlay, market session status popover, notification panel and user menu.
- **18 Complete Interactive Modules** — Command Center, Markets, Watchlists, Strategy Lab, Strategy Library, Backtesting Studio, Research Workspace, Portfolio Overview, Positions, Orders, Execution Center, Risk Analytics, Performance, Trading Journal, Data Sources, Integrations, Notifications and Settings.
- **Centralized & Reconciled Mock Data Layer** — Deterministic synthetic price histories across Indian equities (RELIANCE, HDFCBANK, INFY, TCS, ICICIBANK, etc.), US equities (AAPL, MSFT, NVDA, etc.), ETFs (SPY, QQQ, NIFTYBEES, GOLDBEES), indices (NIFTY 50, BANKNIFTY, S&P 500, NASDAQ-100), futures, forex, commodities and crypto (BTC-USD, ETH-USD). Portfolio totals, positions, sector exposures and equity curves reconcile cleanly with INR as the default base currency (with USD conversion toggle in Settings).
- **Rich Local Interactions** — Sidebar collapse, global search, period switching (`1D`–`ALL`), TanStack Table sorting, multi-filter bars, watchlist creation & symbol editing, visual rule building & saving to Strategy Library, demonstration backtest generation, journal entry modal (React Hook Form + Zod), notification read/dismiss state, CSV exports, and live appearance/density/currency settings.

---

## Technology Stack

| Layer | Technology |
| --- | --- |
| Framework | Next.js (App Router) |
| Language | TypeScript (strict mode) |
| Styling | Tailwind CSS v4 |
| UI Primitives | shadcn/ui (Radix UI) |
| Icons | Lucide React |
| Charts | Recharts |
| Tables | TanStack Table v8 |
| Forms & Validation | React Hook Form + Zod |
| Package Manager | pnpm |

---

## Project Structure

```text
QuantEdge/
├── docs/
│   └── PROTOTYPE_SCOPE.md        # Detailed Phase 1 scope & limitations
├── public/                       # Static assets
├── src/
│   ├── app/
│   │   ├── (dashboard)/          # Persistent application shell + 18 routes
│   │   │   ├── command-center/
│   │   │   ├── markets/
│   │   │   ├── watchlists/
│   │   │   ├── strategy-lab/
│   │   │   ├── strategies/
│   │   │   ├── backtesting/
│   │   │   ├── research/
│   │   │   ├── portfolio/
│   │   │   ├── positions/
│   │   │   ├── orders/
│   │   │   ├── execution/
│   │   │   ├── risk/
│   │   │   ├── performance/
│   │   │   ├── journal/
│   │   │   ├── data-sources/
│   │   │   ├── integrations/
│   │   │   ├── notifications/
│   │   │   └── settings/
│   │   ├── globals.css           # Institutional dark design tokens
│   │   ├── layout.tsx            # Root layout & fonts (Inter + JetBrains Mono)
│   │   └── page.tsx              # Redirects to /command-center
│   ├── components/
│   │   ├── charts/               # EquityCurve, Drawdown, Allocation, Heatmaps
│   │   ├── layout/               # AppSidebar, AppHeader, Breadcrumbs, SearchDialog
│   │   ├── providers/            # QuantEdgeStore (local state) & AppProviders
│   │   ├── shared/               # MetricCard, StatusBadge, FilterBar, States
│   │   ├── tables/               # DataTable, PositionsTable, OrdersTable, StrategyTable
│   │   └── ui/                   # shadcn/ui primitives
│   ├── constants/                # App metadata & navigation definitions
│   ├── data/
│   │   ├── mock/                 # Static instrument, strategy, order & platform fixtures
│   │   ├── market.ts             # Deterministic price series & market queries
│   │   ├── portfolio.ts          # Reconciled portfolio metrics & equity curves
│   │   ├── backtest.ts           # Deterministic demonstration backtest generator
│   │   └── risk.ts               # Portfolio VaR, CVaR, beta & correlation matrix
│   ├── hooks/                    # Custom hooks
│   ├── lib/                      # Formatting, analytics, dates, PRNG, CSV export
│   └── types/                    # Strict TypeScript domain models
├── package.json
├── pnpm-lock.yaml
└── tsconfig.json
```

---

## Installation & Local Development

### Prerequisites

- Node.js 20+
- pnpm 10+

### Setup

```bash
git clone https://github.com/vishnuatgit/QuantEdge.git
cd QuantEdge
git checkout feat/prototype-foundation
pnpm install
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser (automatically redirects to `/command-center`).

---

## Available Commands

| Command | Description |
| --- | --- |
| `pnpm dev` | Start the local Next.js development server |
| `pnpm build` | Build the production bundle |
| `pnpm start` | Start the production server |
| `pnpm lint` | Run ESLint across the codebase |
| `pnpm exec tsc --noEmit` | Run strict TypeScript type-checking |

---

## Prototype Limitations (Phase 1)

- **No Live Market Data:** All prices are frozen demonstration snapshots as of `28 Dec 2026`.
- **No Real Trading or Brokerage Integration:** Orders, executions and paper trading telemetry are simulated and read-only.
- **No Real Backtesting Engine:** Running a backtest in Backtesting Studio displays deterministic demonstration outputs.
- **Client-Side State Only:** Created watchlists, strategies, journal entries, notification read states and settings persist only for the current browser session and reset on full reload.
- **No Authentication or Backend APIs:** Profile and workspace switchers are UI prototypes.

See [docs/PROTOTYPE_SCOPE.md](docs/PROTOTYPE_SCOPE.md) for the full scope breakdown.

---

## Development Roadmap

- **Phase 1 (Current):** Frontend interactive prototype, design system, information architecture and UX validation.
- **Phase 2:** Requirements freeze (BRD / PRD / HLD / LLD), authentication, database schema and market-data ingestion service.
- **Phase 3:** Event-driven backtesting engine, historical market data store and paper-trading execution simulator.
- **Phase 4:** Risk management service, brokerage adapters, real-time streaming telemetry and production operations.
