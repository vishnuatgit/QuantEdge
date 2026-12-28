import type { PositionDefinition } from "@/types";

/** Paper-portfolio starting capital (₹1.10 Cr) at inception — DEMO. */
export const STARTING_CAPITAL = 11_000_000;

/** Cumulative realised P&L from closed simulated trades since inception — DEMO. */
export const REALIZED_PNL = 1_842_310;

/**
 * Open simulated positions. Average entries are in instrument currency.
 * Cash is derived (starting capital + realised P&L − cost basis) so that
 * portfolio totals, positions and performance always reconcile.
 */
export const POSITION_DEFINITIONS: PositionDefinition[] = [
  { id: "pos-001", symbol: "RELIANCE", quantity: 420, avgEntry: 2710.4, strategyId: "stg-momentum-breakout", openedAt: "2026-08-12" },
  { id: "pos-002", symbol: "HDFCBANK", quantity: 650, avgEntry: 1588.1, strategyId: "stg-mean-reversion", openedAt: "2026-10-03" },
  { id: "pos-003", symbol: "INFY", quantity: 500, avgEntry: 1720.55, strategyId: "stg-ma-crossover", openedAt: "2026-07-21" },
  { id: "pos-004", symbol: "TCS", quantity: 180, avgEntry: 4210.0, strategyId: "stg-rsi-reversal", openedAt: "2026-11-18" },
  { id: "pos-005", symbol: "ICICIBANK", quantity: 700, avgEntry: 1150.25, strategyId: "stg-momentum-breakout", openedAt: "2026-06-04" },
  { id: "pos-006", symbol: "NIFTYBEES", quantity: 2500, avgEntry: 245.1, strategyId: "stg-volatility-breakout", openedAt: "2026-05-15" },
  { id: "pos-007", symbol: "AAPL", quantity: 60, avgEntry: 198.3, strategyId: "stg-us-tech-momentum", openedAt: "2026-04-01" },
  { id: "pos-008", symbol: "MSFT", quantity: 30, avgEntry: 405.0, strategyId: "stg-us-tech-momentum", openedAt: "2026-04-01" },
  { id: "pos-009", symbol: "NVDA", quantity: 80, avgEntry: 112.4, strategyId: "stg-us-tech-momentum", openedAt: "2026-06-02" },
  { id: "pos-010", symbol: "SPY", quantity: 15, avgEntry: 548.2, strategyId: "stg-volatility-breakout", openedAt: "2026-03-09" },
  { id: "pos-011", symbol: "BTC-USD", quantity: 0.12, avgEntry: 61200, strategyId: "stg-crypto-trend", openedAt: "2026-02-17" },
  { id: "pos-012", symbol: "ETH-USD", quantity: 2.5, avgEntry: 2890, strategyId: "stg-crypto-trend", openedAt: "2026-09-08" },
];
