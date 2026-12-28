import type { AssetClass, InstrumentDefinition } from "@/types";

/**
 * Instrument master — FICTIONAL DEMONSTRATION SNAPSHOT.
 *
 * Prices are illustrative values frozen "as of" the demo snapshot date. They are
 * not quotes, not delayed data and must never be presented as live.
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

  /* -------------------------------- US equities -------------------------------- */
  { symbol: "AAPL", displaySymbol: "AAPL", name: "Apple Inc.", assetClass: "US_EQUITY", exchange: "NASDAQ", venue: "US", currency: "USD", sector: "Information Technology", price: 232.4, prevClose: 229.87, volume: 48_210_300, marketCap: 3.51e12, trailingReturn: 0.34, factor: "US", beta: 1.1, idioVol: 0.012, decimals: 2 },
  { symbol: "MSFT", displaySymbol: "MSFT", name: "Microsoft Corporation", assetClass: "US_EQUITY", exchange: "NASDAQ", venue: "US", currency: "USD", sector: "Information Technology", price: 438.15, prevClose: 440.62, volume: 19_874_100, marketCap: 3.26e12, trailingReturn: 0.11, factor: "US", beta: 1.0, idioVol: 0.01, decimals: 2 },
  { symbol: "NVDA", displaySymbol: "NVDA", name: "NVIDIA Corporation", assetClass: "US_EQUITY", exchange: "NASDAQ", venue: "US", currency: "USD", sector: "Semiconductors", price: 138.72, prevClose: 135.18, volume: 212_450_800, marketCap: 3.4e12, trailingReturn: 0.58, factor: "US", beta: 1.6, idioVol: 0.022, decimals: 2 },
  { symbol: "AMZN", displaySymbol: "AMZN", name: "Amazon.com Inc.", assetClass: "US_EQUITY", exchange: "NASDAQ", venue: "US", currency: "USD", sector: "Consumer Discretionary", price: 221.3, prevClose: 219.05, volume: 37_120_400, marketCap: 2.33e12, trailingReturn: 0.29, factor: "US", beta: 1.2, idioVol: 0.014, decimals: 2 },
  { symbol: "GOOGL", displaySymbol: "GOOGL", name: "Alphabet Inc. Class A", assetClass: "US_EQUITY", exchange: "NASDAQ", venue: "US", currency: "USD", sector: "Communication Services", price: 191.84, prevClose: 192.95, volume: 25_630_700, marketCap: 2.35e12, trailingReturn: 0.24, factor: "US", beta: 1.05, idioVol: 0.013, decimals: 2 },
  { symbol: "JPM", displaySymbol: "JPM", name: "JPMorgan Chase & Co.", assetClass: "US_EQUITY", exchange: "NYSE", venue: "US", currency: "USD", sector: "Financials", price: 243.6, prevClose: 241.12, volume: 8_412_500, marketCap: 6.85e11, trailingReturn: 0.27, factor: "US", beta: 0.95, idioVol: 0.01, decimals: 2 },

  /* ------------------------------------ ETFs ----------------------------------- */
  { symbol: "SPY", displaySymbol: "SPY", name: "SPDR S&P 500 ETF Trust", assetClass: "ETF", exchange: "NYSE Arca", venue: "US", currency: "USD", sector: "Broad Market", price: 594.2, prevClose: 590.85, volume: 52_340_100, marketCap: 5.8e11, trailingReturn: 0.25, factor: "US", beta: 1.0, idioVol: 0.0015, decimals: 2 },
  { symbol: "QQQ", displaySymbol: "QQQ", name: "Invesco QQQ Trust", assetClass: "ETF", exchange: "NASDAQ", venue: "US", currency: "USD", sector: "Large-cap Growth", price: 512.8, prevClose: 508.36, volume: 31_204_600, marketCap: 3.1e11, trailingReturn: 0.3, factor: "US", beta: 1.2, idioVol: 0.003, decimals: 2 },
  { symbol: "NIFTYBEES", displaySymbol: "NIFTYBEES", name: "Nippon India ETF Nifty 50 BeES", assetClass: "ETF", exchange: "NSE", venue: "NSE", currency: "INR", sector: "Broad Market", price: 268.45, prevClose: 266.9, volume: 9_845_200, marketCap: 3.2e11, trailingReturn: 0.15, factor: "IN", beta: 1.0, idioVol: 0.0012, decimals: 2 },
  { symbol: "GOLDBEES", displaySymbol: "GOLDBEES", name: "Nippon India ETF Gold BeES", assetClass: "ETF", exchange: "NSE", venue: "NSE", currency: "INR", sector: "Gold", price: 64.82, prevClose: 64.51, volume: 12_402_300, marketCap: 1.3e11, trailingReturn: 0.28, factor: "COMMODITY", beta: 0.9, idioVol: 0.003, decimals: 2 },
  { symbol: "GLD", displaySymbol: "GLD", name: "SPDR Gold Shares", assetClass: "ETF", exchange: "NYSE Arca", venue: "US", currency: "USD", sector: "Gold", price: 241.3, prevClose: 240.12, volume: 7_812_400, marketCap: 7.6e10, trailingReturn: 0.31, factor: "COMMODITY", beta: 1.0, idioVol: 0.002, decimals: 2 },

  /* ---------------------------------- Indices ---------------------------------- */
  { symbol: "NIFTY50", displaySymbol: "NIFTY 50", name: "NIFTY 50 Index", assetClass: "INDEX", exchange: "NSE", venue: "NSE", currency: "INR", sector: "Benchmark", price: 24318.45, prevClose: 24142.1, volume: 0, trailingReturn: 0.142, factor: "IN", beta: 1.0, idioVol: 0.0008, decimals: 2 },
  { symbol: "BANKNIFTY", displaySymbol: "BANKNIFTY", name: "NIFTY Bank Index", assetClass: "INDEX", exchange: "NSE", venue: "NSE", currency: "INR", sector: "Benchmark", price: 52140.3, prevClose: 51896.75, volume: 0, trailingReturn: 0.17, factor: "IN", beta: 1.15, idioVol: 0.004, decimals: 2 },
  { symbol: "SENSEX", displaySymbol: "SENSEX", name: "S&P BSE SENSEX", assetClass: "INDEX", exchange: "BSE", venue: "NSE", currency: "INR", sector: "Benchmark", price: 80112.6, prevClose: 79560.4, volume: 0, trailingReturn: 0.13, factor: "IN", beta: 0.98, idioVol: 0.001, decimals: 2 },
  { symbol: "INDIAVIX", displaySymbol: "INDIA VIX", name: "India Volatility Index", assetClass: "INDEX", exchange: "NSE", venue: "NSE", currency: "INR", sector: "Volatility", price: 13.42, prevClose: 14.05, volume: 0, trailingReturn: -0.12, factor: "IN", beta: -2.5, idioVol: 0.035, decimals: 2 },
  { symbol: "SPX", displaySymbol: "S&P 500", name: "S&P 500 Index", assetClass: "INDEX", exchange: "S&P DJI", venue: "US", currency: "USD", sector: "Benchmark", price: 5948.71, prevClose: 5911.8, volume: 0, trailingReturn: 0.24, factor: "US", beta: 1.0, idioVol: 0.0008, decimals: 2 },
  { symbol: "NDX", displaySymbol: "NASDAQ-100", name: "NASDAQ-100 Index", assetClass: "INDEX", exchange: "NASDAQ", venue: "US", currency: "USD", sector: "Benchmark", price: 21326.15, prevClose: 21140.4, volume: 0, trailingReturn: 0.29, factor: "US", beta: 1.2, idioVol: 0.002, decimals: 2 },

  /* ---------------------------------- Futures ---------------------------------- */
  { symbol: "NIFTY-F", displaySymbol: "NIFTY JAN FUT", name: "NIFTY 50 Futures — Jan 2027", assetClass: "FUTURE", exchange: "NSE F&O", venue: "NSE", currency: "INR", sector: "Index Futures", price: 24396.2, prevClose: 24215.6, volume: 9_812_350, trailingReturn: 0.145, factor: "IN", beta: 1.0, idioVol: 0.001, decimals: 2, lotSize: 75 },
  { symbol: "BANKNIFTY-F", displaySymbol: "BANKNIFTY JAN FUT", name: "NIFTY Bank Futures — Jan 2027", assetClass: "FUTURE", exchange: "NSE F&O", venue: "NSE", currency: "INR", sector: "Index Futures", price: 52318.9, prevClose: 52061.4, volume: 3_406_200, trailingReturn: 0.172, factor: "IN", beta: 1.15, idioVol: 0.004, decimals: 2, lotSize: 30 },
  { symbol: "ES-F", displaySymbol: "ES MAR27", name: "E-mini S&P 500 Futures — Mar 2027", assetClass: "FUTURE", exchange: "CME", venue: "CME", currency: "USD", sector: "Index Futures", price: 6012.25, prevClose: 5975.5, volume: 1_412_300, trailingReturn: 0.245, factor: "US", beta: 1.0, idioVol: 0.001, decimals: 2, lotSize: 50 },
  { symbol: "NQ-F", displaySymbol: "NQ MAR27", name: "E-mini Nasdaq-100 Futures — Mar 2027", assetClass: "FUTURE", exchange: "CME", venue: "CME", currency: "USD", sector: "Index Futures", price: 21542, prevClose: 21351.75, volume: 612_400, trailingReturn: 0.295, factor: "US", beta: 1.2, idioVol: 0.002, decimals: 2, lotSize: 20 },
  { symbol: "CL-F", displaySymbol: "CL FEB27", name: "WTI Crude Oil Futures — Feb 2027", assetClass: "FUTURE", exchange: "NYMEX", venue: "CME", currency: "USD", sector: "Energy Futures", price: 71.84, prevClose: 72.61, volume: 284_500, trailingReturn: -0.05, factor: "COMMODITY", beta: 0.5, idioVol: 0.019, decimals: 2, lotSize: 1000 },

  /* ----------------------------------- Forex ----------------------------------- */
  { symbol: "USDINR", displaySymbol: "USD/INR", name: "US Dollar / Indian Rupee", assetClass: "FOREX", exchange: "FX (OTC)", venue: "FX", currency: "INR", sector: "Currency", price: 84.92, prevClose: 84.88, volume: 0, trailingReturn: 0.017, factor: "FX", beta: 0.2, idioVol: 0.0022, decimals: 4 },
  { symbol: "EURUSD", displaySymbol: "EUR/USD", name: "Euro / US Dollar", assetClass: "FOREX", exchange: "FX (OTC)", venue: "FX", currency: "USD", sector: "Currency", price: 1.0412, prevClose: 1.0438, volume: 0, trailingReturn: -0.04, factor: "FX", beta: 1.0, idioVol: 0.004, decimals: 4 },
  { symbol: "GBPUSD", displaySymbol: "GBP/USD", name: "British Pound / US Dollar", assetClass: "FOREX", exchange: "FX (OTC)", venue: "FX", currency: "USD", sector: "Currency", price: 1.2536, prevClose: 1.251, volume: 0, trailingReturn: 0.0, factor: "FX", beta: 0.9, idioVol: 0.0045, decimals: 4 },
  { symbol: "USDJPY", displaySymbol: "USD/JPY", name: "US Dollar / Japanese Yen", assetClass: "FOREX", exchange: "FX (OTC)", venue: "FX", currency: "USD", sector: "Currency", price: 157.42, prevClose: 156.95, volume: 0, trailingReturn: 0.05, factor: "FX", beta: -0.6, idioVol: 0.005, decimals: 2 },
  { symbol: "EURINR", displaySymbol: "EUR/INR", name: "Euro / Indian Rupee", assetClass: "FOREX", exchange: "FX (OTC)", venue: "FX", currency: "INR", sector: "Currency", price: 88.42, prevClose: 88.6, volume: 0, trailingReturn: 0.0, factor: "FX", beta: 0.8, idioVol: 0.004, decimals: 4 },

  /* -------------------------------- Commodities -------------------------------- */
  { symbol: "GOLD", displaySymbol: "GOLD", name: "Gold (MCX, ₹ per 10g)", assetClass: "COMMODITY", exchange: "MCX", venue: "MCX", currency: "INR", sector: "Precious Metals", price: 77845, prevClose: 77412, volume: 18_420, trailingReturn: 0.32, factor: "COMMODITY", beta: 1.0, idioVol: 0.004, decimals: 0 },
  { symbol: "SILVER", displaySymbol: "SILVER", name: "Silver (MCX, ₹ per kg)", assetClass: "COMMODITY", exchange: "MCX", venue: "MCX", currency: "INR", sector: "Precious Metals", price: 91230, prevClose: 90115, volume: 24_310, trailingReturn: 0.29, factor: "COMMODITY", beta: 1.3, idioVol: 0.012, decimals: 0 },
  { symbol: "CRUDEOIL", displaySymbol: "CRUDEOIL", name: "Crude Oil (MCX, ₹ per bbl)", assetClass: "COMMODITY", exchange: "MCX", venue: "MCX", currency: "INR", sector: "Energy", price: 6098, prevClose: 6154, volume: 41_200, trailingReturn: -0.04, factor: "COMMODITY", beta: 0.5, idioVol: 0.018, decimals: 0 },
  { symbol: "NATURALGAS", displaySymbol: "NATURALGAS", name: "Natural Gas (MCX, ₹ per mmBtu)", assetClass: "COMMODITY", exchange: "MCX", venue: "MCX", currency: "INR", sector: "Energy", price: 318.4, prevClose: 309.7, volume: 62_500, trailingReturn: 0.21, factor: "COMMODITY", beta: 0.6, idioVol: 0.03, decimals: 1 },

  /* ------------------------------- Cryptocurrency ------------------------------ */
  { symbol: "BTC-USD", displaySymbol: "BTC-USD", name: "Bitcoin", assetClass: "CRYPTO", exchange: "Crypto (Composite)", venue: "CRYPTO", currency: "USD", sector: "Digital Assets", price: 94820.5, prevClose: 93115.2, volume: 312_450, marketCap: 1.88e12, trailingReturn: 0.55, factor: "CRYPTO", beta: 1.0, idioVol: 0.012, decimals: 2 },
  { symbol: "ETH-USD", displaySymbol: "ETH-USD", name: "Ethereum", assetClass: "CRYPTO", exchange: "Crypto (Composite)", venue: "CRYPTO", currency: "USD", sector: "Digital Assets", price: 3412.75, prevClose: 3486.3, volume: 4_215_800, marketCap: 4.11e11, trailingReturn: 0.18, factor: "CRYPTO", beta: 1.2, idioVol: 0.015, decimals: 2 },
  { symbol: "SOL-USD", displaySymbol: "SOL-USD", name: "Solana", assetClass: "CRYPTO", exchange: "Crypto (Composite)", venue: "CRYPTO", currency: "USD", sector: "Digital Assets", price: 192.36, prevClose: 186.94, volume: 21_456_000, marketCap: 9.2e10, trailingReturn: 0.42, factor: "CRYPTO", beta: 1.4, idioVol: 0.022, decimals: 2 },
];

export const ASSET_CLASS_LABELS: Record<AssetClass, string> = {
  IN_EQUITY: "Indian Equities",
  US_EQUITY: "US Equities",
  ETF: "ETFs",
  INDEX: "Indices",
  FUTURE: "Futures",
  FOREX: "Forex",
  COMMODITY: "Commodities",
  CRYPTO: "Cryptocurrency",
};

export const ASSET_CLASS_ORDER: AssetClass[] = [
  "IN_EQUITY",
  "US_EQUITY",
  "ETF",
  "INDEX",
  "FUTURE",
  "FOREX",
  "COMMODITY",
  "CRYPTO",
];

/** Daily volatility of each shared synthetic factor. */
export const FACTOR_VOL: Record<InstrumentDefinition["factor"], number> = {
  IN: 0.0078,
  US: 0.0085,
  CRYPTO: 0.026,
  COMMODITY: 0.009,
  FX: 0.0035,
};
