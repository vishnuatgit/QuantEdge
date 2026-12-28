# QuantEdge — Phase 1 Prototype Scope

**Version:** `0.1.0-prototype`  
**Branch:** `feat/prototype-foundation`  
**Demo Snapshot Date:** `28 Dec 2026`

---

## 1. Objective

Phase 1 establishes the visual design system, information architecture, navigation shell, financial charting language and interactive UX of **QuantEdge** before freezing backend requirements and system architecture.

Every financial figure, price series, backtest tearsheet and execution record in this prototype is **fictional demonstration data (DEMO / SIMULATED)**.

---

## 2. Implemented Modules & Pages

| # | Route | Module | Description |
| --- | --- | --- | --- |
| 01 | `/command-center` | Command Center | Default landing page with greeting, workspace & market status, 5 KPI cards, equity curve (`1D`–`ALL`) with NIFTY 50 overlay, portfolio allocation, strategy performance, risk overview, strategy health, market overview, watchlist snapshot and recent activity. |
| 02 | `/markets` | Markets | 8-tab asset class browser (Indian Equities, US Equities, ETFs, Indices, Futures, Forex, Commodities, Cryptocurrency), cross-asset search, interactive instrument preview with period chart and session/52W statistics. |
| 03 | `/watchlists` | Watchlists | Multiple watchlists with create/delete list, add/remove instrument modals, symbol search and 1D/1W/1M performance columns using local state. |
| 04 | `/strategy-lab` | Strategy Lab | Visual rule builder (`IF / AND / OR / THEN`) for entry and exit conditions, indicator/period selectors, position sizing & risk parameters, compiled pseudocode preview, React Hook Form + Zod validation, and Save to Library action. |
| 05 | `/strategies` | Strategy Library | Catalogue of systematic strategies (Momentum Breakout, Mean Reversion, Moving Average Crossover, RSI Reversal, Volatility Breakout, Statistical Arbitrage, US Tech Momentum, Crypto Trend Follower, Sector Rotation) with search, category/status filters, TanStack sorting, status toggle and Quick Add modal. |
| 06 | `/backtesting` | Backtesting Studio | Configuration panel (strategy, instrument, capital, date range, timeframe, commission, slippage, benchmark), Run Backtest trigger generating clearly labelled demonstration outputs, 8 core metrics, Equity Curve, Drawdown Curve, Monthly Returns Heatmap, Trade History table, Performance Breakdown and CSV export. |
| — | `/research` | Research Workspace | Quantitative research notes & factor studies with findings, tags, search and New Research Note modal. |
| 07 | `/portfolio` | Portfolio Overview | Portfolio value, invested capital, available capital, realized/unrealized P&L, historical equity curve, asset allocation donut, sector exposure bars, concentration metrics (Top-3, Top-5, HHI) and holdings table. |
| 08 | `/positions` | Positions | Sortable TanStack Table of open simulated positions with symbol, instrument, quantity, average entry, current price, market value, unrealized P&L, return % and associated strategy, plus asset-class/strategy filters and CSV export. |
| 09 | `/orders` | Orders | Read-only simulated order blotter with All / Open / Completed / Cancelled tabs, search filter, sortable columns and CSV export. |
| 10 | `/execution` | Execution Center | Clearly labelled simulated paper trading monitor: paper account equity, pause/resume paper engine toggle, simulated fill rate, latency/slippage stats, per-strategy execution toggles, mock system health and recent executions. |
| 11 | `/risk` | Risk Analytics | Portfolio volatility, maximum drawdown, Sharpe, Sortino, Daily VaR (95%), Daily CVaR (95%), Beta, underwater drawdown chart, 8×8 cross-asset correlation heatmap, marginal risk contribution and single-name concentration caps. |
| 12 | `/performance` | Performance | Cumulative return vs NIFTY 50, 30-day daily returns bar chart, monthly returns heatmap, annual performance comparison table, strategy comparison chart and sleeve attribution table. |
| 13 | `/journal` | Trading Journal | Filterable trade post-mortem cards with outcome badges, tags, notes, lessons learned, execution rating, delete action and a React Hook Form + Zod creation modal. |
| 14 | `/data-sources` | Data Sources | Hypothetical providers (Yahoo Finance, Alpha Vantage, Polygon.io, Twelve Data, Financial Modeling Prep) with connection status, simulated latency, daily quota progress and local connect/disconnect/sync actions. No API keys are collected. |
| 15 | `/integrations` | Integrations | Category-filtered marketplace (Market Data, Brokerages, Analytics, Developer Tools) with local demo enable/disable toggles. |
| 16 | `/notifications` | Notifications | Category tabs (Strategy, Market, Risk, System), Unread Only filter, Mark All Read, per-item read/unread toggle and dismiss actions synced with the header notification badge. |
| 17 | `/settings` | Settings | General profile, Appearance (accent color, compact/comfortable density, reduce motion, demo banner toggle), Command Center preferences (default period, benchmark toggle, widget visibility), Notification preferences, Regional settings (INR/USD display currency, Indian/US number grouping, timezone) and Application Info. |

---

## 3. Prototype Interactions

- Persistent collapsible sidebar (`Ctrl/⌘ + B`) and responsive mobile sheet drawer.
- Global command palette (`Ctrl/⌘ + K`) searching all 18 modules, demo instruments and strategies.
- Workspace switcher in the sidebar header.
- Period selectors (`1D`, `1W`, `1M`, `3M`, `6M`, `1Y`, `ALL`) and benchmark overlay toggle.
- Sortable data tables (TanStack Table) and client-side CSV exports.
- Local CRUD flows for Watchlists, Strategy Lab / Library, Research Notes, Trading Journal, Notifications, Data Sources, Integrations and Settings.

---

## 4. Mock Data Assumptions

- **Deterministic Generation:** Price histories, intraday curves and demonstration backtest paths use seeded Brownian-bridge generators (`src/lib/random.ts`) so values are identical across every render and build.
- **Internal Consistency:** `PORTFOLIO_SUMMARY`, `POSITIONS`, `ASSET_ALLOCATION`, `SECTOR_EXPOSURE`, `PORTFOLIO_EQUITY_CURVE` and `PORTFOLIO_RISK_METRICS` all derive from the same `POSITION_DEFINITIONS` and `INSTRUMENTS` snapshot so totals reconcile (`Total Value = Market Value + Available Capital`, `Available Capital = Starting Capital + Realized P&L − Cost Basis`).
- **Base Currency:** Default portfolio currency is **INR (`₹`)**, with live USD (`$`) conversion using the demo `USD/INR` snapshot rate (`84.92`).

---

## 5. Explicitly Excluded Functionality (Phase 1)

- Live brokerage connections or real order placement/cancellation.
- Real-time market data WebSockets or third-party API credential storage.
- Authentication, authorization or multi-tenant security enforcement.
- Backend API routes, databases or persistent storage across page reloads.
- True event-driven historical backtesting calculations or live strategy execution engines.
- Formal BRD, PRD, HLD or LLD engineering documents (deferred until prototype review).

---

## 6. Known Limitations

- All user-created records (watchlists, custom strategies, journal entries, research notes) live in React context memory and reset on browser refresh.
- Recharts visualizations require client-side rendering; container dimensions are fixed-height responsive wrappers.
- Market session indicators reflect the frozen demo snapshot rather than a live exchange calendar.
