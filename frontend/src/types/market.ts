/* -------------------------------------------------------------------------- */
/*  Market & instrument types                                                 */
/* -------------------------------------------------------------------------- */

export type Currency = "INR" | "USD";

export type AssetClass =
  | "IN_EQUITY"
  | "US_EQUITY"
  | "ETF"
  | "INDEX"
  | "FUTURE"
  | "FOREX"
  | "COMMODITY"
  | "CRYPTO";

/** Trading venue — drives the (clock-based) session status. */
export type MarketVenue = "NSE" | "US" | "MCX" | "CME" | "FX" | "CRYPTO";

export type MarketFactor = "IN" | "US" | "CRYPTO" | "COMMODITY" | "FX";

export type SessionStatus = "open" | "closed" | "pre-market" | "post-market";

export interface InstrumentDefinition {
  /** URL-safe unique key, e.g. `NIFTY50`, `BTC-USD`. */
  symbol: string;
  /** Human-friendly ticker, e.g. `NIFTY 50`, `USD/INR`. */
  displaySymbol: string;
  name: string;
  assetClass: AssetClass;
  exchange: string;
  venue: MarketVenue;
  currency: Currency;
  sector: string;
  /** Snapshot last price (fictional). */
  price: number;
  /** Snapshot previous close (fictional). */
  prevClose: number;
  /** Snapshot session volume (units / contracts). */
  volume: number;
  /** Approximate market capitalisation in instrument currency. */
  marketCap?: number;
  /** Total return over the full demo history window — shapes the price series. */
  trailingReturn: number;
  /** Shared market factor the synthetic series loads on. */
  factor: MarketFactor;
  /** Sensitivity to the shared factor. */
  beta: number;
  /** Idiosyncratic daily volatility of log returns. */
  idioVol: number;
  decimals: number;
  lotSize?: number;
}

export interface Instrument extends InstrumentDefinition {
  change: number;
  changePct: number;
  open: number;
  high: number;
  low: number;
  high52w: number;
  low52w: number;
}

export interface PricePoint {
  /** ISO date (YYYY-MM-DD) or ISO datetime for intraday series. */
  date: string;
  value: number;
}

export interface MarketSession {
  venue: MarketVenue;
  label: string;
  status: SessionStatus;
  hours: string;
}
