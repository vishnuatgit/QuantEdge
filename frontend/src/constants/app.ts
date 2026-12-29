export const APP_NAME = "QuantEdge";
export const APP_TAGLINE = "Think Quantitatively. Trade Systematically.";
export const APP_DESCRIPTION =
  "A unified quantitative trading intelligence platform for researching, designing, evaluating and monitoring systematic trading strategies.";
export const APP_VERSION = "1.1.0";
export const APP_PHASE = "Paper Trading & Quant Platform";

/**
 * Latest release & verified snapshot date. Sample intraday/fallback quotes remain
 * explicitly labelled SIMULATED; real EOD/historical data is imported from official
 * NSE/BSE Bhavcopy CSVs or the pre-loaded split-adjusted Kaggle NIFTY 50 archive.
 */
export const DEMO_AS_OF = "2026-12-29";
export const DEMO_AS_OF_LABEL = "29 Dec 2026";

/** Portfolio inception — start of the Indian financial year. */
export const PORTFOLIO_INCEPTION = "2025-04-01";

export const DEMO_DISCLAIMER =
  "Simulated ₹10,00,000 paper-trading platform with zero real-money brokerage execution. Official NSE/BSE EOD Bhavcopy CSVs and Market Pulse snapshots are labelled CSV_IMPORTED / END_OF_DAY; fallback series remain explicitly labelled SIMULATED.";

export const RISK_FREE_RATE = 0.065; // Indian 91-day T-bill proxy (assumption)
export const TRADING_DAYS_PER_YEAR = 252;
