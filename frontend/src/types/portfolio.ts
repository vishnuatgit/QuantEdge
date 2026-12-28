import type { AssetClass, Currency } from "./market";

/* -------------------------------------------------------------------------- */
/*  Portfolio types                                                           */
/* -------------------------------------------------------------------------- */

export interface PositionDefinition {
  id: string;
  symbol: string;
  quantity: number;
  /** Average entry in the instrument's own currency. */
  avgEntry: number;
  strategyId: string;
  openedAt: string;
}

export interface Position {
  id: string;
  symbol: string;
  displaySymbol: string;
  name: string;
  assetClass: AssetClass;
  sector: string;
  currency: Currency;
  quantity: number;
  avgEntry: number;
  currentPrice: number;
  /** Market value in instrument currency. */
  marketValueLocal: number;
  /** Values below are in the portfolio base currency (INR). */
  marketValue: number;
  costBasis: number;
  unrealizedPnl: number;
  unrealizedPnlPct: number;
  dayPnl: number;
  weight: number;
  strategyId: string;
  strategyName: string;
  openedAt: string;
}

export interface PortfolioSummary {
  baseCurrency: Currency;
  startingCapital: number;
  totalValue: number;
  investedCapital: number;
  marketValue: number;
  availableCapital: number;
  realizedPnl: number;
  unrealizedPnl: number;
  totalPnl: number;
  totalReturnPct: number;
  dayPnl: number;
  dayPnlPct: number;
  positionsCount: number;
  activeStrategies: number;
  usdInr: number;
}

export interface AllocationSlice {
  key: string;
  label: string;
  value: number;
  weight: number;
  color: string;
}

export type ChartPeriod = "1D" | "1W" | "1M" | "3M" | "6M" | "1Y" | "ALL";

export interface EquityPoint {
  date: string;
  equity: number;
  benchmark: number;
}
