export type GlossaryCategory =
  | "Basics & Trading"
  | "Indicators & Signals"
  | "Backtesting Metrics"
  | "Risk, Options & Data";

export interface GlossaryTerm {
  term: string;
  category: GlossaryCategory;
  shortMeaning: string;
  example: string;
  whereToSee: { label: string; href: string };
}

export const GLOSSARY_CATEGORIES: GlossaryCategory[] = [
  "Basics & Trading",
  "Indicators & Signals",
  "Backtesting Metrics",
  "Risk, Options & Data",
];

export const GLOSSARY_TERMS: GlossaryTerm[] = [
  {
    term: "Paper Trading (₹10L Account)",
    category: "Basics & Trading",
    shortMeaning: "Practice buying and selling Indian stocks with virtual ₹10,00,000 — zero real money at risk.",
    example: "Buy 10 RELIANCE at ₹1,220 in Execution Center; fees and P&L behave like a real broker ledger.",
    whereToSee: { label: "Execution Center", href: "/execution" },
  },
  {
    term: "LTP (Last Traded Price)",
    category: "Basics & Trading",
    shortMeaning: "The most recent price at which a stock traded on NSE or BSE, shown in ₹ INR.",
    example: "RELIANCE LTP ₹1,220.70 means one share last changed hands at ₹1,220.70.",
    whereToSee: { label: "Markets", href: "/markets" },
  },
  {
    term: "Market vs Limit Order",
    category: "Basics & Trading",
    shortMeaning: "A Market order fills immediately at the current price; a Limit order waits until the price hits your chosen level or better.",
    example: "Set a BUY LIMIT at ₹1,200 on RELIANCE if you only want to buy on a ₹20 dip.",
    whereToSee: { label: "Execution Center", href: "/execution" },
  },
  {
    term: "Stop-Loss & Target",
    category: "Basics & Trading",
    shortMeaning: "Stop-Loss is your safety exit price to cap a loss; Target is where you plan to book profit.",
    example: "Buy at ₹1,220 with Stop-Loss ₹1,180 (-₹40 risk) and Target ₹1,300 (+₹80 goal).",
    whereToSee: { label: "Portfolio Signals", href: "/portfolio#trade-signals" },
  },
  {
    term: "Risk:Reward (R:R)",
    category: "Basics & Trading",
    shortMeaning: "Compares how much you aim to earn versus how much you risk losing on a trade.",
    example: "2:1 R:R means aiming to make ₹2 for every ₹1 risked — you can profit even winning under 50% of trades.",
    whereToSee: { label: "Portfolio Signals", href: "/portfolio#trade-signals" },
  },
  {
    term: "Indian Statutory Costs",
    category: "Basics & Trading",
    shortMeaning: "Real NSE/BSE taxes and fees deducted on every simulated fill: brokerage, STT, exchange txn, SEBI fee, stamp duty & GST.",
    example: "A strategy that looks profitable before taxes can lose money after frequent turnover costs.",
    whereToSee: { label: "Backtesting", href: "/backtesting" },
  },
  {
    term: "EMA Crossover (12/26)",
    category: "Indicators & Signals",
    shortMeaning: "Compares a fast 12-day moving average to a slow 26-day average to spot trend direction.",
    example: "EMA spread +1.5% means recent prices sit above the slower trend — bullish momentum.",
    whereToSee: { label: "Strategy Advisor", href: "/backtesting" },
  },
  {
    term: "RSI (14)",
    category: "Indicators & Signals",
    shortMeaning: "Relative Strength Index (0–100) measuring if a stock moved too fast up or down recently.",
    example: "Below 35 = oversold (sharp dip, potential bounce); above 68 = overbought (stretched high).",
    whereToSee: { label: "Trade Signals", href: "/portfolio#trade-signals" },
  },
  {
    term: "MACD Histogram",
    category: "Indicators & Signals",
    shortMeaning: "Shows whether upward or downward momentum is speeding up or slowing down.",
    example: "Positive MACD histogram confirms buyers are accelerating; negative means momentum is fading.",
    whereToSee: { label: "Quant Intelligence", href: "/intelligence" },
  },
  {
    term: "Bollinger Bands (20, 2σ)",
    category: "Indicators & Signals",
    shortMeaning: "Volatility envelope around a 20-day average price — widens in stormy markets, tightens in calm ones.",
    example: "Price closing below the lower band often snaps back toward the middle 20-day average in range-bound stocks.",
    whereToSee: { label: "Backtesting", href: "/backtesting" },
  },
  {
    term: "Donchian Breakout (20/10)",
    category: "Indicators & Signals",
    shortMeaning: "Buys when price breaks above its highest high of the last 20 days and exits on a 10-day low.",
    example: "Captures big surprise rallies without trying to predict tops.",
    whereToSee: { label: "Strategy Arena", href: "/backtesting" },
  },
  {
    term: "20D Channel Position",
    category: "Indicators & Signals",
    shortMeaning: "Where today's price sits between its 20-day low (0%) and 20-day high (100%).",
    example: "90% means near recent highs (breakout watch); 15% means near recent lows (bounce watch).",
    whereToSee: { label: "Strategy Advisor", href: "/intelligence" },
  },
  {
    term: "Sharpe Ratio",
    category: "Backtesting Metrics",
    shortMeaning: "Measures return earned per unit of risk/volatility. Higher means smoother, steadier growth.",
    example: "Sharpe > 1.0 is solid; > 2.0 is very strong; negative means worse than cash.",
    whereToSee: { label: "Backtesting", href: "/backtesting" },
  },
  {
    term: "Sortino Ratio",
    category: "Backtesting Metrics",
    shortMeaning: "Like Sharpe, but only penalizes harmful downside drops — not upside spikes.",
    example: "If Sortino is much higher than Sharpe, most volatility came from big winning days.",
    whereToSee: { label: "Strategy Arena", href: "/backtesting" },
  },
  {
    term: "Max Drawdown",
    category: "Backtesting Metrics",
    shortMeaning: "The biggest peak-to-bottom drop your portfolio suffered during the test period.",
    example: "-12% Max Drawdown means ₹10,00,000 briefly fell to ₹8,80,000 before recovering.",
    whereToSee: { label: "Backtesting", href: "/backtesting" },
  },
  {
    term: "CAGR",
    category: "Backtesting Metrics",
    shortMeaning: "Compound Annual Growth Rate — your smoothed average yearly return percentage.",
    example: "₹10L growing to ₹12.1L over 2 years equals a 10% CAGR.",
    whereToSee: { label: "Performance", href: "/performance" },
  },
  {
    term: "Win Rate & Profit Factor",
    category: "Backtesting Metrics",
    shortMeaning: "Win Rate is % of trades that made money. Profit Factor is total rupee profits ÷ total rupee losses.",
    example: "A 40% win rate still makes money if Profit Factor is > 1.5 (winners much bigger than losers).",
    whereToSee: { label: "Backtesting", href: "/backtesting" },
  },
  {
    term: "IS/OOS & Monte Carlo",
    category: "Backtesting Metrics",
    shortMeaning: "In-Sample trains/checks rules; Out-Of-Sample tests unseen future dates. Monte Carlo shuffles trades to show luck vs skill.",
    example: "If a strategy works in IS (2019–2020) and fails in OOS (2021), it was likely overfitted.",
    whereToSee: { label: "Backtesting", href: "/backtesting" },
  },
  {
    term: "Beta (β) & Stress Test",
    category: "Risk, Options & Data",
    shortMeaning: "Beta shows how strongly a stock moves with NIFTY 50 (β 1.2 moves ~1.2× the index). Stress testing simulates crashes.",
    example: "Click '-10% Black Swan' on Portfolio to see your exact rupee impact across holdings.",
    whereToSee: { label: "Portfolio Stress Test", href: "/portfolio" },
  },
  {
    term: "VaR & CVaR (95%)",
    category: "Risk, Options & Data",
    shortMeaning: "Value at Risk estimates a bad-day rupee loss 95% of the time; CVaR is the average loss on the worst 5% days.",
    example: "Daily 95% VaR ₹12,000 means roughly 1 in 20 days could lose ₹12,000 or more.",
    whereToSee: { label: "Risk Dashboard", href: "/risk" },
  },
  {
    term: "Emergency Kill Switch",
    category: "Risk, Options & Data",
    shortMeaning: "A master safety brake that instantly blocks all new paper orders if something goes wrong.",
    example: "Independent of strategy logic — can be toggled from Execution Center or Risk page.",
    whereToSee: { label: "Risk Dashboard", href: "/risk" },
  },
  {
    term: "Options Greeks (Δ, Γ, Θ, ν)",
    category: "Risk, Options & Data",
    shortMeaning: "Delta = price sensitivity; Gamma = how fast Delta shifts; Theta = daily time decay; Vega = sensitivity to volatility.",
    example: "Selling an Iron Condor earns positive daily Theta if NIFTY stays calm inside the wings.",
    whereToSee: { label: "Options Terminal", href: "/options" },
  },
  {
    term: "TWAP / VWAP / Iceberg",
    category: "Risk, Options & Data",
    shortMeaning: "Execution algos that split a big order into smaller slices over time to reduce price impact (slippage).",
    example: "Split 200 shares into 5 slices of 40 instead of moving the price with one lump order.",
    whereToSee: { label: "Execution Center", href: "/execution" },
  },
  {
    term: "Data Source Badges",
    category: "Risk, Options & Data",
    shortMeaning: "Every price is labeled honestly: NSE CSV = real exchange snapshot; IMPORTED = 2016–2021 NSE bars; YF DELAYED = ~15m delayed Yahoo; SIMULATED = sample demo data.",
    example: "Never confuses synthetic demo candles with real exchange quotes.",
    whereToSee: { label: "Data Sources", href: "/data-sources" },
  },
];
