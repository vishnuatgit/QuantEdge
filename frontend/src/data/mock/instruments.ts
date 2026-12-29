import type { AssetClass, InstrumentDefinition } from "@/types";

/**
 * Instrument master — INR-only Indian market snapshot (DEMO).
 *
 * Prices are illustrative values frozen "as of" the demo snapshot date. They are
 * not live quotes and must never be presented as live exchange feeds.
 */
export const INSTRUMENT_DEFINITIONS: InstrumentDefinition[] = [
  /* ------------------------------ Indian equities ------------------------------ */
  { symbol: "RELIANCE", displaySymbol: "RELIANCE", name: "Reliance Industries Ltd", assetClass: "IN_EQUITY", exchange: "NSE", venue: "NSE", currency: "INR", sector: "Energy", price: 2948.6, prevClose: 2921.35, volume: 6_842_310, marketCap: 19.95e12, trailingReturn: 0.12, factor: "IN", beta: 1.05, idioVol: 0.011, decimals: 2 },
  { symbol: "HDFCBANK", displaySymbol: "HDFCBANK", name: "HDFC Bank Ltd", assetClass: "IN_EQUITY", exchange: "NSE", venue: "NSE", currency: "INR", sector: "Financials", price: 1712.35, prevClose: 1706.8, volume: 9_120_450, marketCap: 13.05e12, trailingReturn: 0.18, factor: "IN", beta: 0.95, idioVol: 0.009, decimals: 2 },
  { symbol: "INFY", displaySymbol: "INFY", name: "Infosys Ltd", assetClass: "IN_EQUITY", exchange: "NSE", venue: "NSE", currency: "INR", sector: "Information Technology", price: 1876.2, prevClose: 1851.1, volume: 5_634_200, marketCap: 7.79e12, trailingReturn: 0.22, factor: "IN", beta: 0.8, idioVol: 0.013, decimals: 2 },
  { symbol: "TCS", displaySymbol: "TCS", name: "Tata Consultancy Services Ltd", assetClass: "IN_EQUITY", exchange: "NSE", venue: "NSE", currency: "INR", sector: "Information Technology", price: 4125.8, prevClose: 4168.45, volume: 2_015_870, marketCap: 14.93e12, trailingReturn: 0.02, factor: "IN", beta: 0.75, idioVol: 0.011, decimals: 2 },
  { symbol: "ICICIBANK", displaySymbol: "ICICIBANK", name: "ICICI Bank Ltd", assetClass: "IN_EQUITY", exchange: "NSE", venue: "NSE", currency: "INR", sector: "Financials", price: 1284.5, prevClose: 1269.9, volume: 11_243_600, marketCap: 9.05e12, trailingReturn: 0.31, factor: "IN", beta: 1.05, idioVol: 0.01, decimals: 2 },
  { symbol: "SBIN", displaySymbol: "SBIN", name: "State Bank of India", assetClass: "IN_EQUITY", exchange: "NSE", venue: "NSE", currency: "INR", sector: "Financials", price: 812.4, prevClose: 818.65, volume: 14_352_800, marketCap: 7.25e12, trailingReturn: 0.09, factor: "IN", beta: 1.2, idioVol: 0.013, decimals: 2 },
  { symbol: "LT", displaySymbol: "LT", name: "Larsen & Toubro Ltd", assetClass: "IN_EQUITY", exchange: "NSE", venue: "NSE", currency: "INR", sector: "Industrials", price: 3642.15, prevClose: 3611.7, volume: 1_874_300, marketCap: 5.01e12, trailingReturn: 0.16, factor: "IN", beta: 1.1, idioVol: 0.011, decimals: 2 },
  { symbol: "BHARTIARTL", displaySymbol: "BHARTIARTL", name: "Bharti Airtel Ltd", assetClass: "IN_EQUITY", exchange: "NSE", venue: "NSE", currency: "INR", sector: "Communication Services", price: 1598.75, prevClose: 1587.2, volume: 4_512_900, marketCap: 9.58e12, trailingReturn: 0.38, factor: "IN", beta: 0.7, idioVol: 0.01, decimals: 2 },
  { symbol: "ITC", displaySymbol: "ITC", name: "ITC Ltd", assetClass: "IN_EQUITY", exchange: "NSE", venue: "NSE", currency: "INR", sector: "Consumer Staples", price: 476.4, prevClose: 473.1, volume: 10_421_600, marketCap: 5.95e12, trailingReturn: 0.14, factor: "IN", beta: 0.65, idioVol: 0.009, decimals: 2 },
  { symbol: "AXISBANK", displaySymbol: "AXISBANK", name: "Axis Bank Ltd", assetClass: "IN_EQUITY", exchange: "NSE", venue: "NSE", currency: "INR", sector: "Financials", price: 1094.8, prevClose: 1086.2, volume: 7_310_900, marketCap: 3.38e12, trailingReturn: 0.19, factor: "IN", beta: 1.15, idioVol: 0.012, decimals: 2 },
  { symbol: "TATAMOTORS", displaySymbol: "TATAMOTORS", name: "Tata Motors Ltd", assetClass: "IN_EQUITY", exchange: "NSE", venue: "NSE", currency: "INR", sector: "Automobiles", price: 748.5, prevClose: 754.2, volume: 12_840_300, marketCap: 2.75e12, trailingReturn: 0.08, factor: "IN", beta: 1.35, idioVol: 0.016, decimals: 2 },
  { symbol: "MARUTI", displaySymbol: "MARUTI", name: "Maruti Suzuki India Ltd", assetClass: "IN_EQUITY", exchange: "NSE", venue: "NSE", currency: "INR", sector: "Automobiles", price: 11240.0, prevClose: 11165.0, volume: 412_800, marketCap: 3.53e12, trailingReturn: 0.21, factor: "IN", beta: 0.85, idioVol: 0.011, decimals: 2 },
  { symbol: "SUNPHARMA", displaySymbol: "SUNPHARMA", name: "Sun Pharmaceutical Industries Ltd", assetClass: "IN_EQUITY", exchange: "NSE", venue: "NSE", currency: "INR", sector: "Healthcare", price: 1842.6, prevClose: 1829.4, volume: 2_198_500, marketCap: 4.42e12, trailingReturn: 0.27, factor: "IN", beta: 0.6, idioVol: 0.01, decimals: 2 },
  { symbol: "WIPRO", displaySymbol: "WIPRO", name: "Wipro Ltd", assetClass: "IN_EQUITY", exchange: "NSE", venue: "NSE", currency: "INR", sector: "Information Technology", price: 308.4, prevClose: 305.1, volume: 15_620_400, marketCap: 3.22e12, trailingReturn: 0.17, factor: "IN", beta: 0.9, idioVol: 0.013, decimals: 2 },
  { symbol: "BAJFINANCE", displaySymbol: "BAJFINANCE", name: "Bajaj Finance Ltd", assetClass: "IN_EQUITY", exchange: "NSE", venue: "NSE", currency: "INR", sector: "Financials", price: 6945.0, prevClose: 6892.0, volume: 1_240_700, marketCap: 4.30e12, trailingReturn: 0.11, factor: "IN", beta: 1.25, idioVol: 0.014, decimals: 2 },

  /* ------------------------------------ ETFs ----------------------------------- */
  { symbol: "NIFTYBEES", displaySymbol: "NIFTYBEES", name: "Nippon India ETF Nifty 50 BeES", assetClass: "ETF", exchange: "NSE", venue: "NSE", currency: "INR", sector: "Broad Market", price: 268.45, prevClose: 266.9, volume: 9_845_200, marketCap: 3.2e11, trailingReturn: 0.15, factor: "IN", beta: 1.0, idioVol: 0.0012, decimals: 2 },
  { symbol: "BANKBEES", displaySymbol: "BANKBEES", name: "Nippon India ETF Bank BeES", assetClass: "ETF", exchange: "NSE", venue: "NSE", currency: "INR", sector: "Financials", price: 528.4, prevClose: 525.9, volume: 3_412_600, marketCap: 1.8e11, trailingReturn: 0.17, factor: "IN", beta: 1.15, idioVol: 0.003, decimals: 2 },
  { symbol: "GOLDBEES", displaySymbol: "GOLDBEES", name: "Nippon India ETF Gold BeES", assetClass: "ETF", exchange: "NSE", venue: "NSE", currency: "INR", sector: "Gold", price: 64.82, prevClose: 64.51, volume: 12_402_300, marketCap: 1.3e11, trailingReturn: 0.28, factor: "COMMODITY", beta: 0.9, idioVol: 0.003, decimals: 2 },
  { symbol: "LIQUIDBEES", displaySymbol: "LIQUIDBEES", name: "Nippon India ETF Liquid BeES", assetClass: "ETF", exchange: "NSE", venue: "NSE", currency: "INR", sector: "Cash Equivalent", price: 1000.01, prevClose: 1000.0, volume: 2_845_100, marketCap: 9.5e10, trailingReturn: 0.06, factor: "IN", beta: 0.01, idioVol: 0.0002, decimals: 2 },

  /* ---------------------------------- Indices ---------------------------------- */
  { symbol: "NIFTY50", displaySymbol: "NIFTY 50", name: "NIFTY 50 Index", assetClass: "INDEX", exchange: "NSE", venue: "NSE", currency: "INR", sector: "Benchmark", price: 24318.45, prevClose: 24142.1, volume: 0, trailingReturn: 0.142, factor: "IN", beta: 1.0, idioVol: 0.0008, decimals: 2 },
  { symbol: "BANKNIFTY", displaySymbol: "BANKNIFTY", name: "NIFTY Bank Index", assetClass: "INDEX", exchange: "NSE", venue: "NSE", currency: "INR", sector: "Benchmark", price: 52140.3, prevClose: 51896.75, volume: 0, trailingReturn: 0.17, factor: "IN", beta: 1.15, idioVol: 0.004, decimals: 2 },
  { symbol: "SENSEX", displaySymbol: "SENSEX", name: "S&P BSE SENSEX", assetClass: "INDEX", exchange: "BSE", venue: "BSE", currency: "INR", sector: "Benchmark", price: 80112.6, prevClose: 79560.4, volume: 0, trailingReturn: 0.13, factor: "IN", beta: 0.98, idioVol: 0.001, decimals: 2 },
  { symbol: "NIFTYIT", displaySymbol: "NIFTY IT", name: "NIFTY IT Index", assetClass: "INDEX", exchange: "NSE", venue: "NSE", currency: "INR", sector: "Information Technology", price: 43812.5, prevClose: 43590.2, volume: 0, trailingReturn: 0.19, factor: "IN", beta: 0.85, idioVol: 0.007, decimals: 2 },
  { symbol: "INDIAVIX", displaySymbol: "INDIA VIX", name: "India Volatility Index", assetClass: "INDEX", exchange: "NSE", venue: "NSE", currency: "INR", sector: "Volatility", price: 13.42, prevClose: 14.05, volume: 0, trailingReturn: -0.12, factor: "IN", beta: -2.5, idioVol: 0.035, decimals: 2 },

  /* ---------------------------------- Futures ---------------------------------- */
  { symbol: "NIFTY-F", displaySymbol: "NIFTY JAN FUT", name: "NIFTY 50 Futures — Jan 2027", assetClass: "FUTURE", exchange: "NSE F&O", venue: "NSE", currency: "INR", sector: "Index Futures", price: 24396.2, prevClose: 24215.6, volume: 9_812_350, trailingReturn: 0.145, factor: "IN", beta: 1.0, idioVol: 0.001, decimals: 2, lotSize: 75 },
  { symbol: "BANKNIFTY-F", displaySymbol: "BANKNIFTY JAN FUT", name: "NIFTY Bank Futures — Jan 2027", assetClass: "FUTURE", exchange: "NSE F&O", venue: "NSE", currency: "INR", sector: "Index Futures", price: 52318.9, prevClose: 52061.4, volume: 3_406_200, trailingReturn: 0.172, factor: "IN", beta: 1.15, idioVol: 0.004, decimals: 2, lotSize: 30 },

  /* -------------------------------- Commodities -------------------------------- */
  { symbol: "GOLD", displaySymbol: "GOLD", name: "Gold (MCX, ₹ per 10g)", assetClass: "COMMODITY", exchange: "MCX", venue: "MCX", currency: "INR", sector: "Precious Metals", price: 77845, prevClose: 77412, volume: 18_420, trailingReturn: 0.32, factor: "COMMODITY", beta: 1.0, idioVol: 0.004, decimals: 0 },
  { symbol: "SILVER", displaySymbol: "SILVER", name: "Silver (MCX, ₹ per kg)", assetClass: "COMMODITY", exchange: "MCX", venue: "MCX", currency: "INR", sector: "Precious Metals", price: 91230, prevClose: 90115, volume: 24_310, trailingReturn: 0.29, factor: "COMMODITY", beta: 1.3, idioVol: 0.012, decimals: 0 },
  { symbol: "CRUDEOIL", displaySymbol: "CRUDEOIL", name: "Crude Oil (MCX, ₹ per bbl)", assetClass: "COMMODITY", exchange: "MCX", venue: "MCX", currency: "INR", sector: "Energy", price: 6098, prevClose: 6154, volume: 41_200, trailingReturn: -0.04, factor: "COMMODITY", beta: 0.5, idioVol: 0.018, decimals: 0 },
  { symbol: "NATURALGAS", displaySymbol: "NATURALGAS", name: "Natural Gas (MCX, ₹ per mmBtu)", assetClass: "COMMODITY", exchange: "MCX", venue: "MCX", currency: "INR", sector: "Energy", price: 318.4, prevClose: 309.7, volume: 62_500, trailingReturn: 0.21, factor: "COMMODITY", beta: 0.6, idioVol: 0.03, decimals: 1 },
];

export const ASSET_CLASS_LABELS: Record<AssetClass, string> = {
  IN_EQUITY: "Indian Equities",
  ETF: "ETFs",
  INDEX: "Indices",
  FUTURE: "Futures",
  COMMODITY: "Commodities",
};

export const ASSET_CLASS_ORDER: AssetClass[] = [
  "IN_EQUITY",
  "ETF",
  "INDEX",
  "FUTURE",
  "COMMODITY",
];

/** Daily volatility of each shared synthetic factor. */
export const FACTOR_VOL: Record<InstrumentDefinition["factor"], number> = {
  IN: 0.0078,
  COMMODITY: 0.009,
};
