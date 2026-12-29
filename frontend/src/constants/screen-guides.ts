export type GuideCategory = "Workspace" | "Strategies" | "Portfolio" | "Research & Quant" | "System";

export interface ScreenGuide {
  href: string;
  title: string;
  category: GuideCategory;
  tagline: string;
  bestFor: string;
  steps: string[];
  proTips: string[];
  modeTips: {
    visual: string;
    hybrid: string;
    developer: string;
  };
  nextSteps: { label: string; href: string }[];
}

export interface PlatformPlaybook {
  id: "visual" | "hybrid" | "developer";
  title: string;
  subtitle: string;
  goal: string;
  steps: { title: string; detail: string; href: string }[];
}

export const PLATFORM_PLAYBOOKS: PlatformPlaybook[] = [
  {
    id: "visual",
    title: "Beginner (Zero-to-Algo)",
    subtitle: "No coding required — learn systematically on ₹10,00,000 paper capital",
    goal: "Go from zero trading knowledge to testing a rule-based strategy and tracking paper trades safely.",
    steps: [
      { title: "Start in Beginner Mode", detail: "Pick 'Beginner' on Command Center to keep navigation simple and focused.", href: "/command-center" },
      { title: "Clone a Ready Strategy", detail: "Browse the Marketplace and clone EMA Crossover or RSI Mean Reversion in 1 click.", href: "/marketplace" },
      { title: "Inspect Rules in Plain English", detail: "Open Strategy Builder to tweak stop-loss, take-profit, and entry rules visually.", href: "/strategy-lab" },
      { title: "Run a Real-Data Backtest", detail: "Click 'Use Real NSE Data (2016–2021)' in Backtesting Studio and read the plain-English verdict.", href: "/backtesting" },
      { title: "Practice With ₹10L Paper Cash", detail: "Click 'Seed Demo Trades' or place a small simulated order — zero real money at risk.", href: "/execution" },
    ],
  },
  {
    id: "hybrid",
    title: "Intermediate Systematic Trader",
    subtitle: "Optimize parameters, manage risk budgets & validate out-of-sample stability",
    goal: "Avoid overfitting by testing robustness across walk-forward splits, risk metrics, and multi-asset portfolios.",
    steps: [
      { title: "Screen NSE/BSE Leaders", detail: "Compare instruments and save high-liquidity candidates to workspace Watchlists.", href: "/markets" },
      { title: "Run Walk-Forward Optimizer", detail: "Optimize parameters on 70% IS / 30% OOS splits ranked by anti-overfitting Robustness Score.", href: "/optimizer" },
      { title: "Inspect Risk & Correlations", detail: "Check VaR (95%), CVaR, drawdown, HHI concentration, and cross-asset correlations.", href: "/risk" },
      { title: "Analyze Options Payoffs", detail: "Test Iron Condor, Covered Call & Bull Call Spread payoffs with exact Black-Scholes Greeks.", href: "/marketplace" },
      { title: "Log Post-Mortems", detail: "Track execution discipline and lessons learned in your workspace Trading Journal.", href: "/journal" },
    ],
  },
  {
    id: "developer",
    title: "Advanced Quant & Developer",
    subtitle: "Python SDK, isolated subprocess sandbox, cointegration & REST APIs",
    goal: "Build, validate, version, and backtest custom quantitative models on shared institutional infrastructure.",
    steps: [
      { title: "Upload Custom OHLCV CSVs", detail: "Ingest validated datasets alongside split-adjusted Kaggle NSE data in Data Sources.", href: "/data-sources" },
      { title: "Test Cointegration & Pairs", detail: "Run Engle-Granger ADF tests, OU half-life, and 2-leg market-neutral pairs backtests.", href: "/research" },
      { title: "Code in Python Sandbox", detail: "Write causal pandas/numpy strategies, validate AST policy, execute safely & save versions.", href: "/python-workspace" },
      { title: "Compare Saved Experiments", detail: "Audit Sharpe, drawdown, and overfitting warnings across persisted backtest runs.", href: "/experiments" },
      { title: "Automate & Govern via RBAC", detail: "Inspect OpenAPI docs, test API endpoints, and verify role permissions + audit logs.", href: "/developer-api" },
    ],
  },
];

export const SCREEN_GUIDES: Record<string, ScreenGuide> = {
  "/command-center": {
    href: "/command-center",
    title: "Command Center",
    category: "Workspace",
    tagline: "Your home cockpit for ₹10L paper equity, 6-month portfolio simulation, and persona switching.",
    bestFor: "Checking account health and choosing your experience level in under 10 seconds.",
    steps: [
      "Pick your Experience Mode card (Beginner, Intermediate, or Advanced Algo) to tailor sidebar complexity.",
      "Review the live ₹10,00,000 paper account snapshot synced directly from the FastAPI ledger.",
      "Toggle between the MACD 6-month portfolio simulation and the 3-strategy ensemble curve vs NIFTY 50.",
      "Jump directly into Backtesting, Strategy Builder, or Execution Center using the quick actions.",
    ],
    proTips: [
      "Switching workspaces in the left sidebar instantly reloads that workspace's isolated ₹10L paper account.",
      "Experience Mode changes layout simplicity — it never changes your RBAC security permissions.",
    ],
    modeTips: {
      visual: "Stick with the 4 core KPI cards and click 'Marketplace' to clone your first strategy without coding.",
      hybrid: "Compare the 3-strategy ensemble drawdown against single-strategy MACD to see diversification benefits.",
      developer: "Monitor backend online status and jump straight into Python Workspace or API Explorer.",
    },
    nextSteps: [
      { label: "Open Marketplace", href: "/marketplace" },
      { label: "Run Backtest", href: "/backtesting" },
      { label: "Paper Execution", href: "/execution" },
    ],
  },
  "/markets": {
    href: "/markets",
    title: "Markets",
    category: "Workspace",
    tagline: "NSE & BSE instrument master with split-adjusted Kaggle historical charts.",
    bestFor: "Discovering liquid equities, comparing indices, and inspecting real historical OHLCV price action.",
    steps: [
      "Filter instruments using the tabs (NSE/BSE Equities, Indian Indices, F&O Contracts).",
      "Switch the top-right provider between Sample Dataset (SIMULATED) and Kaggle NSE Split-Adj (IMPORTED).",
      "Click any row to load its historical price chart and exchange-specific token metadata.",
      "Click 'Watch' to save the symbol straight into your workspace's primary watchlist.",
    ],
    proTips: [
      "NSE and BSE symbols keep distinct IDs (e.g., NSE:RELIANCE vs BSE:500325) so orders never conflate venues.",
      "Use 'Kaggle NSE Split-Adj' to inspect clean 2016–2021 history with corporate-action splits already adjusted.",
    ],
    modeTips: {
      visual: "Start with familiar NIFTY 50 stocks like RELIANCE, HDFCBANK, TCS, and INFY.",
      hybrid: "Star high-trend leaders before running walk-forward optimization on them.",
      developer: "Verify distinct exchange tokens and data provenance tags before scripting data pipelines.",
    },
    nextSteps: [
      { label: "View Watchlists", href: "/watchlists" },
      { label: "Backtest Selected Stock", href: "/backtesting" },
    ],
  },
  "/intelligence": {
    href: "/intelligence",
    title: "Quant Intelligence",
    category: "Workspace",
    tagline: "Market regime classifier, strategy health monitor, NIFTY 50 anomaly screener & grounded Q&A.",
    bestFor: "Turning raw NSE snapshots and workspace backtests into actionable systematic decisions.",
    steps: [
      "Ask the data-grounded assistant a question (or click any prompt chip) to get cited numbers.",
      "Check the Market Regime card to see whether the market favors Trend, Mean Reversion, or Defensive strategies.",
      "Review Strategy Health scores to spot degraded or untested strategies before paper deployment.",
      "Filter NIFTY 50 constituents by 52W extremes, momentum, turnover, or pre-open anomalies and star symbols to watch.",
    ],
    proTips: [
      "All Q&A answers are computed deterministically from stored CSV snapshots and your ledger — zero hallucinations.",
    ],
    modeTips: {
      visual: "Start with the one-click Q&A prompt chips to understand market breadth in plain English.",
      hybrid: "Align strategy deployment with the active regime and monitor Watch/Degraded alerts weekly.",
      developer: "Query /api/v1/intelligence/* endpoints directly to automate morning research digests.",
    },
    nextSteps: [
      { label: "Options Terminal", href: "/options" },
      { label: "Paper Execution", href: "/execution" },
    ],
  },
  "/options": {
    href: "/options",
    title: "Options Terminal",
    category: "Strategies",
    tagline: "Strike-wise option chain, ATM straddle expected move, Greeks/IV solver & payoff lab.",
    bestFor: "Evaluating defined-risk F&O structures, volatility skew, and expiry breakevens safely.",
    steps: [
      "Select an underlying (NIFTY 50 automatically uses the official NSE CSV spot when available), expiry days, and Base IV.",
      "Inspect the strike-wise Option Chain with ATM highlighting, PCR (OI), Max Pain, and ATM Straddle expected move.",
      "Switch to Strategy Payoff Lab to simulate Iron Condor, Bull Call Spread, Straddle, or Covered Call expiry curves.",
      "Use the Greeks & IV Solver to invert implied volatility from an observed option price.",
    ],
    proTips: [
      "All options analytics are clearly tagged ANALYTICAL_BLACK_SCHOLES — no live F&O execution.",
    ],
    modeTips: {
      visual: "Start with Iron Condor or Bull Call Spread to see capped risk/reward payoff curves.",
      hybrid: "Compare expected move (0.85 × ATM straddle) against your short strike cushion.",
      developer: "Integrate /api/v1/options/chain and /api/v1/options/analyze into custom volatility scripts.",
    },
    nextSteps: [
      { label: "Quant Intelligence", href: "/intelligence" },
      { label: "Portfolio Optimizer", href: "/portfolio" },
    ],
  },
  "/watchlists": {
    href: "/watchlists",
    title: "Watchlists",
    category: "Workspace",
    tagline: "Workspace-persisted custom symbol lists with live FastAPI quotes.",
    bestFor: "Organizing your trading universe by theme (e.g., Banking Alpha, High-Beta Momentum).",
    steps: [
      "Click 'New Watchlist' to create a theme-based list stored in your active workspace.",
      "Click 'Add Instrument' to add NSE/BSE equities or benchmark indices.",
      "Filter inside a list by symbol name or jump straight to Backtesting for any row.",
    ],
    proTips: [
      "Each workspace keeps its own separate watchlists — Personal and Research lists never leak across teams.",
    ],
    modeTips: {
      visual: "Keep 1 focused list of 5–8 stocks you understand well.",
      hybrid: "Group mean-reversion vs breakout candidates separately for cleaner backtest reviews.",
      developer: "Watchlists are persisted via /api/v1/watchlists for easy API automation.",
    },
    nextSteps: [
      { label: "Explore Markets", href: "/markets" },
      { label: "Open Backtesting", href: "/backtesting" },
    ],
  },
  "/marketplace": {
    href: "/marketplace",
    title: "Strategy Marketplace",
    category: "Strategies",
    tagline: "14/14 operational strategies across Trend, Momentum, Mean Reversion, Breakout, Statistical & Options.",
    bestFor: "Starting fast with proven systematic templates instead of building from scratch.",
    steps: [
      "Filter templates by category tab or search by indicator logic.",
      "Read Entry, Exit, and Risk Profile before cloning — no strategy guarantees future returns.",
      "For Equity/Statistical templates: click 'Clone to Library' to save a copy or 'Backtest' to run immediately.",
      "For Options templates (Iron Condor, Covered Call, Bull Call Spread): click 'Payoff & Greeks' to explore expiry P&L, breakevens, margin, and net Greeks.",
    ],
    proTips: [
      "Inside the Options Payoff modal, change IV% and Days to Expiry to see Vega and Theta sensitivity in real time.",
      "All Options models are clearly tagged ANALYTICAL_BLACK_SCHOLES (no live F&O execution).",
    ],
    modeTips: {
      visual: "Clone EMA Crossover or RSI Mean Reversion first — they're the easiest to understand.",
      hybrid: "Compare Trend Following (Donchian/Supertrend) vs Mean Reversion (Bollinger/VWAP) across regimes.",
      developer: "Inspect Statistical Pairs Trading and Options payoff curves, then customize logic in Python Workspace.",
    },
    nextSteps: [
      { label: "Strategy Library", href: "/strategies" },
      { label: "Backtesting Studio", href: "/backtesting" },
    ],
  },
  "/strategy-lab": {
    href: "/strategy-lab",
    title: "Strategy Builder",
    category: "Strategies",
    tagline: "Visual no-code rule composer that saves directly into your workspace Strategy Library.",
    bestFor: "Turning a trading idea into exact IF / AND / OR entry and exit rules without writing code.",
    steps: [
      "Name your strategy, pick a category, universe, and timeframe (15m, 1H, 1D).",
      "Compose Entry Rules using indicators (RSI, EMA, SMA, Bollinger, ATR, VWAP, Volume) and AND/OR logic.",
      "Set Exit Rules plus protective Stop-Loss %, Take-Profit %, Max Open Positions, and Position Sizing.",
      "Read the Plain-English Strategy Summary on the right to double-check your logic before saving.",
      "Click Save Strategy — it persists in FastAPI as a 'visual_custom' strategy ready for backtesting.",
    ],
    proTips: [
      "Always pair a momentum/mean-reversion entry with a clear stop-loss rule to cap single-trade drawdown.",
      "Keep entry rules simple (2–3 conditions max) — overly complex rules usually overfit historical noise.",
    ],
    modeTips: {
      visual: "Use the default RSI Pullback template and tweak just one threshold to see how rules read in English.",
      hybrid: "Combine a trend filter (Price > SMA 50) with an entry trigger (RSI < 30) for higher signal quality.",
      developer: "Saved rules serialize as structured JSON consumed by the causal engine in backend/app/strategies/engine.py.",
    },
    nextSteps: [
      { label: "View Strategy Library", href: "/strategies" },
      { label: "Backtest Your Strategy", href: "/backtesting" },
    ],
  },
  "/backtesting": {
    href: "/backtesting",
    title: "Backtesting Studio",
    category: "Strategies",
    tagline: "Event-driven next-bar-open backtester with Indian statutory costs, IS/OOS, walk-forward & Monte Carlo.",
    bestFor: "Stress-testing whether a strategy actually holds up after brokerage, STT, GST, and slippage.",
    steps: [
      "Select any built-in or custom strategy saved from Strategy Builder or Marketplace.",
      "Pick an NSE/BSE instrument and click 'Use Real NSE Data (2016–2021)' for split-adjusted Kaggle history.",
      "Choose Daily (1d), 1 Hour (1h), or 15 Min (15m) timeframe and set realistic slippage (e.g., 5 bps).",
      "Click 'Run Backtest' and check the Equity Curve, Drawdown, Monthly Heatmap, Trade History & Validation tab.",
      "Review any yellow Overfitting Warnings before approving the strategy for paper trading.",
    ],
    proTips: [
      "Never judge a strategy by Total Return alone — look at Out-of-Sample Sharpe, Max Drawdown, and Profit Factor.",
      "Signals generated at bar close execute at the NEXT bar open — strictly zero look-ahead bias.",
    ],
    modeTips: {
      visual: "Focus on the 4 core verdict cards first; expand advanced metrics only when you're ready.",
      hybrid: "Check the 3-fold Walk-Forward and 300-run Monte Carlo p95 drawdown to gauge worst-case risk.",
      developer: "Compare Imported Kaggle vs Sample runs and export trade CSVs for deeper notebook diagnostics.",
    },
    nextSteps: [
      { label: "Optimize Parameters", href: "/optimizer" },
      { label: "Compare Experiments", href: "/experiments" },
      { label: "Deploy to Paper", href: "/strategies" },
    ],
  },
  "/strategies": {
    href: "/strategies",
    title: "Strategy Library",
    category: "Strategies",
    tagline: "Workspace strategy registry with RBAC-enforced lifecycle governance.",
    bestFor: "Managing strategies from Draft → Validated → Backtested → Approved → Paper Trading → Paused.",
    steps: [
      "Review built-in Shared templates and your workspace's custom strategies side by side.",
      "Check lifecycle badges and last backtest Return & Sharpe right in the table.",
      "Advance a strategy step-by-step: Validate → Backtest → Approve → Deploy (Paper Trading).",
      "Click Pause anytime to stop a deployed strategy from generating new simulated signals.",
    ],
    proTips: [
      "Only authorized roles can Approve ('strategy:approve') or Deploy ('paper:deploy') strategies.",
      "Every lifecycle transition is logged in Audit Logs for governance.",
    ],
    modeTips: {
      visual: "Use Quick Add to draft an idea fast, then move to Backtesting Studio.",
      hybrid: "Only promote strategies that pass Out-of-Sample validation to Approved status.",
      developer: "Custom workspace strategies never leak to other teams; built-ins are marked 'Shared'.",
    },
    nextSteps: [
      { label: "Run Strategy Cycle", href: "/execution" },
      { label: "Check Audit Logs", href: "/admin/roles" },
    ],
  },
  "/optimizer": {
    href: "/optimizer",
    title: "Parameter Optimizer",
    category: "Strategies",
    tagline: "Walk-forward 70% In-Sample / 30% Out-of-Sample parameter screening ranked by Robustness Score.",
    bestFor: "Finding parameter combinations that stay stable out-of-sample instead of curve-fitting.",
    steps: [
      "Choose any of the 11 operational equity/statistical strategies.",
      "Pick an NSE instrument and Data Source (Sample or Split-Adjusted Kaggle NSE).",
      "Click 'Run Walk-Forward Optimizer' and inspect IS vs OOS Return, Sharpe, and Max Drawdown.",
      "Prefer top-ranked candidates tagged LOW/MODERATE overfitting risk over highest raw IS return.",
    ],
    proTips: [
      "Big drops from In-Sample Sharpe to Out-of-Sample Sharpe are the #1 red flag for overfitting.",
    ],
    modeTips: {
      visual: "Pick the top row highlighted in teal — it balances return with stability.",
      hybrid: "Compare neighbors: a good parameter set sits in a broad plateau, not a narrow lucky spike.",
      developer: "Extend grids cleanly inside backend/app/backtesting/optimizer.py.",
    },
    nextSteps: [
      { label: "Verify in Backtesting", href: "/backtesting" },
      { label: "Track Experiments", href: "/experiments" },
    ],
  },
  "/algorithms": {
    href: "/algorithms",
    title: "Algorithm Library",
    category: "Strategies",
    tagline: "All 30/30 causal technical indicators, statistical tests & live Black-Scholes Greeks calculator.",
    bestFor: "Checking exact indicator warm-up requirements, formulas, and pricing options interactively.",
    steps: [
      "Browse all 30 operational algorithms by category tab (Trend, Momentum, Volatility, Statistical, Options).",
      "Scroll to the Black-Scholes Greeks Calculator to test Spot, Strike, Expiry Days, IV%, and CE/PE pricing.",
      "Inspect the analytical Option Chain showing volatility smile, Greeks, PCR (OI), and Max Pain strike.",
    ],
    proTips: [
      "Warm-up bars tell you how much historical data an indicator needs before generating valid signals.",
    ],
    modeTips: {
      visual: "Use this as your cheat-sheet whenever you see an unfamiliar indicator name in Strategy Builder.",
      hybrid: "Check Delta and daily Theta in the Option Chain before analyzing multi-leg spreads.",
      developer: "Every indicator is strictly causal (uses data ≤ t only) inside backend/app/indicators/technical.py.",
    },
    nextSteps: [
      { label: "Analyze Option Strategies", href: "/marketplace" },
      { label: "Test in Strategy Builder", href: "/strategy-lab" },
    ],
  },
  "/execution": {
    href: "/execution",
    title: "Paper Account & Execution Center",
    category: "Portfolio",
    tagline: "₹10,00,000 simulated paper trading engine with pre-trade risk checks, ledger reconciliation & kill switch.",
    bestFor: "Practicing order routing, testing LIMIT/STOP fills, and verifying accounting accuracy with zero risk.",
    steps: [
      "Click 'Seed Demo Trades' for an instant 3-trade NSE scenario, or submit your own MARKET/LIMIT order.",
      "Click 'Match Open Orders' to revalue positions at mark-to-market prices and trigger resting LIMIT/STOP orders.",
      "Click 'Run Strategy Cycle' to evaluate all deployed ('paper_trading') strategies and route valid signals.",
      "Test the red 'Kill Switch' button — it immediately halts new paper orders and fires a risk notification.",
      "Use 'Reset ₹10L' (with confirmation) anytime to start fresh with a clean reconciled ledger.",
    ],
    proTips: [
      "Watch the 'Ledger Reconciliation' card — it proves cash + positions match every debit, fee, and statutory tax within ₹0.05.",
      "Every fill auto-deducts realistic Indian equity costs (brokerage, STT, GST, exchange & SEBI fees, stamp duty).",
    ],
    modeTips: {
      visual: "Use 'Seed Demo Trades' first, then open Portfolio, Positions, and Orders to see everything sync live.",
      hybrid: "Test placing a LIMIT buy below market price, then click 'Match Open Orders' to inspect order lifecycle.",
      developer: "Idempotency keys prevent duplicate order execution; every mutation writes an audit log entry.",
    },
    nextSteps: [
      { label: "Portfolio Overview", href: "/portfolio" },
      { label: "Orders Blotter", href: "/orders" },
      { label: "Risk Analytics", href: "/risk" },
    ],
  },
  "/portfolio": {
    href: "/portfolio",
    title: "Portfolio Overview",
    category: "Portfolio",
    tagline: "Real-time workspace capital allocation, invested equity, P&L & concentration metrics.",
    bestFor: "Seeing your entire ₹10L workspace portfolio at a glance.",
    steps: [
      "Inspect Equity, Invested Capital, Available Cash, Realized P&L, and Unrealized P&L.",
      "Check the Capital Allocation donut to see cash vs deployed equity ratio.",
      "Monitor Top-3 Weight and HHI Index so no single stock dominates your risk budget.",
    ],
    proTips: [
      "All numbers come live from the FastAPI accounting ledger — switching workspaces updates the portfolio immediately.",
    ],
    modeTips: {
      visual: "Aim to keep plenty of available cash while learning — the default max exposure limit is 70%.",
      hybrid: "Track realized trading costs alongside gross P&L to measure net edge.",
      developer: "Powered by GET /api/v1/paper/account and /api/v1/risk/analytics.",
    },
    nextSteps: [
      { label: "Inspect Positions", href: "/positions" },
      { label: "Open Risk Analytics", href: "/risk" },
    ],
  },
  "/positions": {
    href: "/positions",
    title: "Positions",
    category: "Portfolio",
    tagline: "Open simulated holdings with average entry, mark-to-market price & strategy attribution.",
    bestFor: "Monitoring individual open trades and exporting holdings to CSV.",
    steps: [
      "Search by symbol or filter by associated strategy.",
      "Inspect Unrealized P&L and Return % for each open position.",
      "Click 'Export CSV' to download your current workspace holdings.",
    ],
    proTips: [
      "Click 'Match Open Orders' on Execution Center to mark open positions to current quotes.",
    ],
    modeTips: {
      visual: "Check which positions are underwater vs profitable before placing additional orders.",
      hybrid: "Review strategy attribution to spot which algorithm drives your open risk.",
      developer: "Verify weighted-average entry math across partial buy/sell fills.",
    },
    nextSteps: [
      { label: "Orders Blotter", href: "/orders" },
      { label: "Execution Center", href: "/execution" },
    ],
  },
  "/orders": {
    href: "/orders",
    title: "Orders",
    category: "Portfolio",
    tagline: "Complete workspace order blotter with status tabs, rejection reasons & RBAC-guarded cancellation.",
    bestFor: "Auditing every filled, open, cancelled, and risk-rejected simulated order.",
    steps: [
      "Filter by tab: All Orders, Open, Filled, or Cancelled / Rejected.",
      "Read inline rejection reasons if pre-trade risk blocked an order (e.g., Kill Switch or Exposure limit).",
      "Click 'Cancel' on any OPEN order (requires 'paper:order' permission).",
    ],
    proTips: [
      "Rejected orders are kept permanently in the blotter for full auditability.",
    ],
    modeTips: {
      visual: "Check this page right after placing a trade in Execution Center to confirm status.",
      hybrid: "Use Open tab + Execution Center's 'Match Open Orders' to test limit-order workflows.",
      developer: "Export blotter CSV to reconcile order IDs against /api/v1/paper/ledger.",
    },
    nextSteps: [
      { label: "Execution Center", href: "/execution" },
      { label: "Trading Journal", href: "/journal" },
    ],
  },
  "/risk": {
    href: "/risk",
    title: "Risk Analytics",
    category: "Portfolio",
    tagline: "Portfolio volatility, VaR (95%), CVaR, Sharpe, HHI concentration & cross-asset correlation matrix.",
    bestFor: "Measuring how much you could lose on a bad day before scaling exposure.",
    steps: [
      "Inspect Daily VaR (95%) and CVaR (Expected Shortfall) in both % and INR terms.",
      "Read the Correlation Matrix — avoid stacking multiple positions with correlation > 0.8.",
      "Check single-name bars against the 15% soft cap and verify your active Pre-Trade Controls.",
    ],
    proTips: [
      "Holding two highly correlated bank stocks doubles sector risk even if they look like separate positions.",
    ],
    modeTips: {
      visual: "Focus on VaR (typical worst 5% day loss) and Max Drawdown before increasing size.",
      hybrid: "Use HHI and Top-3 weight to keep portfolio diversification balanced.",
      developer: "All risk limits are enforced server-side inside validate_pre_trade_risk() before fills occur.",
    },
    nextSteps: [
      { label: "Manage Kill Switch", href: "/execution" },
      { label: "Performance Attribution", href: "/performance" },
    ],
  },
  "/performance": {
    href: "/performance",
    title: "Performance Analytics",
    category: "Portfolio",
    tagline: "Live ₹10L equity snapshot, 3-strategy ensemble attribution vs NIFTY 50 & persisted experiments.",
    bestFor: "Comparing multi-strategy sleeve returns against benchmark performance.",
    steps: [
      "Review live paper equity alongside the 6-month ₹10L ensemble return vs NIFTY 50.",
      "Inspect the 30-session daily return bars for return clustering and volatility.",
      "Compare Momentum, Mean Reversion, and Breakout sleeve Sharpe ratios in the Attribution table.",
    ],
    proTips: [
      "Combining uncorrelated strategy sleeves often raises Sharpe ratio while reducing max drawdown.",
    ],
    modeTips: {
      visual: "Check whether the teal strategy line stays smoother than the NIFTY 50 benchmark.",
      hybrid: "Evaluate which sleeve contributed positive net P&L after statutory charges.",
      developer: "Review all saved workspace backtest runs at the bottom for reproducibility.",
    },
    nextSteps: [
      { label: "Backtesting Studio", href: "/backtesting" },
      { label: "Experiments", href: "/experiments" },
    ],
  },
  "/journal": {
    href: "/journal",
    title: "Trading Journal",
    category: "Portfolio",
    tagline: "Workspace-persisted trade post-mortems, execution ratings & systematic lessons.",
    bestFor: "Building repeatable discipline by documenting why trades won or lost.",
    steps: [
      "Click 'New Journal Entry' to log symbol, strategy, outcome, P&L, notes, tags, and lessons.",
      "Filter entries by outcome (Win / Loss / Breakeven / Open) or search tags.",
      "Review past lessons before tweaking strategy parameters or sizing up.",
    ],
    proTips: [
      "Good journaling separates luck from process — rate execution quality even on losing trades.",
    ],
    modeTips: {
      visual: "Write 1 sentence on what happened and 1 sentence on what you'll repeat next time.",
      hybrid: "Tag setups (e.g., #breakout, #overextended) to find recurring mistakes fast.",
      developer: "Persisted via /api/v1/journal and isolated per workspace.",
    },
    nextSteps: [
      { label: "Orders Blotter", href: "/orders" },
      { label: "Strategy Lab", href: "/strategy-lab" },
    ],
  },
  "/data-sources": {
    href: "/data-sources",
    title: "Datasets & CSV Import",
    category: "Research & Quant",
    tagline: "Licensed NSE/BSE/TrueData adapter states + validated OHLCV CSV importer.",
    bestFor: "Uploading authentic historical datasets and checking exact data provenance.",
    steps: [
      "Inspect each provider's status — unsubscribed licensed feeds honestly return HTTP 503 (zero scraping).",
      "Prepare an OHLCV CSV with headers: timestamp, open, high, low, close, volume.",
      "Select the target NSE/BSE instrument and timeframe, then upload to validate & ingest into the database.",
    ],
    proTips: [
      "19,770 split/bonus-adjusted daily bars from Kaggle NIFTY 50 (2016–2021) are already pre-loaded under IMPORTED.",
      "QuantEdge strictly validates H ≥ max(O,C) and L ≤ min(O,C) before storing any bar.",
    ],
    modeTips: {
      visual: "Just know that 'IMPORTED' means real historical CSV data and 'SIMULATED' means demo data.",
      hybrid: "Always double-check whether your dataset is split-adjusted before running multi-year backtests.",
      developer: "Configure licensed API keys in .env during Month-1 production rollout (see ONE_MONTH_PRODUCTION_ROADMAP.md).",
    },
    nextSteps: [
      { label: "Backtest Imported Data", href: "/backtesting" },
      { label: "Research Lab", href: "/research" },
    ],
  },
  "/experiments": {
    href: "/experiments",
    title: "Experiments",
    category: "Research & Quant",
    tagline: "Persistent log of every backtest & Python sandbox run for reproducibility.",
    bestFor: "Comparing runs side by side and catching overfitting warnings before deploying.",
    steps: [
      "Browse saved runs triggered from Backtesting Studio or Python Workspace.",
      "Compare Return, Sharpe, Max Drawdown, Win Rate, and Trade Count across datasets.",
      "Inspect overfitting warnings attached to each experiment.",
    ],
    proTips: [
      "Experiments are isolated per workspace — research lab runs stay cleanly separated from team runs.",
    ],
    modeTips: {
      visual: "Think of this as your lab notebook of every backtest you've tried.",
      hybrid: "Track how parameter tweaks changed Out-of-Sample stability over time.",
      developer: "Runs created via POST /developer/run-python-backtest appear here automatically with PYB-* IDs.",
    },
    nextSteps: [
      { label: "Run New Backtest", href: "/backtesting" },
      { label: "Open Python Workspace", href: "/python-workspace" },
    ],
  },
  "/research": {
    href: "/research",
    title: "Research Workspace",
    category: "Research & Quant",
    tagline: "Engle-Granger cointegration lab, 2-leg market-neutral pairs backtester & persisted notes.",
    bestFor: "Testing statistical relationships between NSE stock pairs and documenting hypotheses.",
    steps: [
      "Pick two related stocks (e.g., NSE:HDFCBANK & NSE:ICICIBANK) and a dataset source.",
      "Click 'Test & Backtest Pair' to compute OLS hedge ratio, ADF t-statistic, OU half-life & 2-leg spread backtest.",
      "Record your hypotheses and findings permanently using 'New Research Note'.",
    ],
    proTips: [
      "An ADF t-stat below -3.34 indicates statistical cointegration at the 5% significance level.",
    ],
    modeTips: {
      visual: "Try pairing two major banks or two IT leaders to see how closely their prices move together.",
      hybrid: "Look for high correlation + short half-life (mean reverts quickly) for pairs trading.",
      developer: "Test split-adjusted Kaggle 2016–2021 data vs Sample data to compare spread stationarity.",
    },
    nextSteps: [
      { label: "Python Workspace", href: "/python-workspace" },
      { label: "Datasets & CSV", href: "/data-sources" },
    ],
  },
  "/python-workspace": {
    href: "/python-workspace",
    title: "Python Workspace",
    category: "Research & Quant",
    tagline: "Code custom strategies with AST safety checks, isolated subprocess backtesting & version history.",
    bestFor: "Developing full custom pandas/numpy trading logic safely inside QuantEdge.",
    steps: [
      "Implement def generate_signals(df, params) returning +1 (BUY), -1 (SELL), or 0 (HOLD).",
      "Click 'Validate AST' — forbidden imports like os, sys, subprocess, socket, eval/exec are blocked.",
      "Pick an instrument & dataset, then click 'Run Sandboxed Backtest' to run inside an isolated Python child process.",
      "Inspect stdout logs, runtime ms, metrics, and equity curve — then click 'Save Version' to checkpoint your code.",
    ],
    proTips: [
      "Always use .shift(1) or causal rolling windows so bar t never peeks at bar t+1.",
      "Allowed imports in sandbox: pandas, numpy, math.",
    ],
    modeTips: {
      visual: "Start with the pre-loaded 9/21 EMA example and change just the numbers 9 and 21 to experiment!",
      hybrid: "Add a Volume or RSI filter to the starter script and compare Sharpe vs the baseline.",
      developer: "Runs under python -I with restricted builtins and a hard 6s wall-clock timeout.",
    },
    nextSteps: [
      { label: "Compare in Experiments", href: "/experiments" },
      { label: "Explore REST API", href: "/developer-api" },
    ],
  },
  "/developer-api": {
    href: "/developer-api",
    title: "API Explorer",
    category: "Research & Quant",
    tagline: "Live REST API reference, OpenAPI Swagger launcher & backend health verification.",
    bestFor: "Inspecting endpoints, request schemas, and testing integrations.",
    steps: [
      "Verify backend status and currency/timezone configuration.",
      "Browse documented v1/v2 REST endpoints across Market Data, Strategies, Backtesting, Options, Paper Trading & IAM.",
      "Open http://localhost:8000/docs for interactive Swagger try-it-out requests.",
    ],
    proTips: [
      "Include X-User-Id and X-Workspace-Id headers in demo API calls to test server-side RBAC and workspace isolation.",
    ],
    modeTips: {
      visual: "Mostly for developers — use the visual screens unless you want to inspect the engine.",
      hybrid: "Great place to check which endpoints power each analytics widget.",
      developer: "All endpoints follow strict Pydantic validation and return structured HTTP 403/400/503 errors.",
    },
    nextSteps: [
      { label: "Python Workspace", href: "/python-workspace" },
      { label: "Users & RBAC", href: "/admin/roles" },
    ],
  },
  "/admin/roles": {
    href: "/admin/roles",
    title: "Users, Roles & Audit Logs",
    category: "System",
    tagline: "Multi-workspace governance with 8 RBAC roles, 17 permissions, invitations & immutable audit logs.",
    bestFor: "Demonstrating institutional access control and verifying server-side security.",
    steps: [
      "Create a new Workspace — it automatically provisions its own isolated ₹10L paper account & watchlists.",
      "Invite a member with a specific role (e.g., Analyst, Trader, Viewer).",
      "Switch the top-right persona dropdown to 'Read-only Viewer' to verify blocked UI & HTTP 403 enforcement.",
      "Review ALLOWED and DENIED actions inside the Audit Logs table.",
    ],
    proTips: [
      "A single user can hold different roles in different workspaces (e.g., Admin in Research, Viewer in Team).",
    ],
    modeTips: {
      visual: "Try switching to Read-only Viewer briefly to see how QuantEdge protects trading actions.",
      hybrid: "Check audit logs after toggling the Kill Switch or resetting a paper account.",
      developer: "Every protected FastAPI endpoint checks permissions server-side via require_permission().",
    },
    nextSteps: [
      { label: "Notifications", href: "/notifications" },
      { label: "Settings", href: "/settings" },
    ],
  },
  "/integrations": {
    href: "/integrations",
    title: "Integrations",
    category: "System",
    tagline: "Workspace-persisted integration toggles alongside live backend market data adapter states.",
    bestFor: "Managing market data, brokerage, analytics, and developer tool connections per workspace.",
    steps: [
      "Inspect the top badge row for real .env backend adapter status (ACTIVE vs UNSUBSCRIBED).",
      "Filter by category and toggle demo integrations on/off — state persists in your workspace DB.",
    ],
    proTips: [
      "No real API credentials are stored in frontend code; commercial keys live strictly in backend/.env.",
    ],
    modeTips: {
      visual: "Use this to preview which ecosystem tools QuantEdge connects to.",
      hybrid: "Enable analytics tools you plan to use during research.",
      developer: "Follow docs/ONE_MONTH_PRODUCTION_ROADMAP.md Week 2 to wire live TrueData/NSE WebSockets.",
    },
    nextSteps: [
      { label: "Data Sources", href: "/data-sources" },
      { label: "Settings", href: "/settings" },
    ],
  },
  "/notifications": {
    href: "/notifications",
    title: "Notifications",
    category: "System",
    tagline: "Workspace-persisted alerts for paper order fills, risk rejections, kill-switch toggles & system notices.",
    bestFor: "Keeping track of everything happening automatically across your paper account.",
    steps: [
      "Filter by category (Strategy, Market, Risk, System) or toggle 'Unread Only'.",
      "Place a paper order or toggle the Kill Switch in Execution Center to watch live alerts appear here.",
      "Mark individual items read, dismiss them, or click 'Mark All Read'.",
    ],
    proTips: [
      "The sidebar badge count stays synced with your unread alert count.",
    ],
    modeTips: {
      visual: "Check Risk Alerts anytime an order doesn't fill as expected.",
      hybrid: "Review order fill alerts together with your Trading Journal.",
      developer: "Auto-emitted inside backend/app/api/router.py on order & risk mutations.",
    },
    nextSteps: [
      { label: "Execution Center", href: "/execution" },
      { label: "Risk Analytics", href: "/risk" },
    ],
  },
  "/settings": {
    href: "/settings",
    title: "Settings",
    category: "System",
    tagline: "Appearance, density, Command Center widget visibility, alerts & regional formatting.",
    bestFor: "Customizing QuantEdge to match how you read charts and dense financial tables.",
    steps: [
      "Adjust accent, layout density, currency/locale formatting, or Dashboard widgets across tabs.",
      "Click 'Save to Workspace' to persist your preferences in FastAPI for the active workspace.",
      "Click 'Reset Defaults' anytime to restore clean institutional defaults.",
    ],
    proTips: [
      "Use 'Compact' density on laptops if you prefer seeing more table rows without scrolling.",
    ],
    modeTips: {
      visual: "Comfortable density + INR formatting gives the cleanest learning experience.",
      hybrid: "Toggle off widgets you don't use to keep Command Center sharp and distraction-free.",
      developer: "Preferences persist via GET/PATCH /api/v1/settings scoped by workspace.",
    },
    nextSteps: [
      { label: "Command Center", href: "/command-center" },
      { label: "Full Guide Playbook", href: "/guide" },
    ],
  },
  "/guide": {
    href: "/guide",
    title: "How to Use Guide",
    category: "System",
    tagline: "Complete platform playbook and searchable step-by-step guides for every single screen.",
    bestFor: "Mastering QuantEdge fast — from absolute beginner to institutional quant workflows.",
    steps: [
      "Pick a Persona Playbook track at the top matching your experience level.",
      "Click 'Switch to Mode' to instantly adapt QuantEdge's navigation and screens to that track.",
      "Search or filter the All-Screens Guide below to jump straight into any workflow.",
    ],
    proTips: [
      "From ANY page, click 'How to Use This Page' in the bottom-left sidebar (or the top-right ? icon) for instant context-aware tips.",
    ],
    modeTips: {
      visual: "Follow the 5-step Beginner track from top to bottom — takes ~10 minutes!",
      hybrid: "Use the Intermediate track to move from single backtests to robust portfolio optimization.",
      developer: "Use the Advanced Quant track to test Python sandbox execution, cointegration & RBAC.",
    },
    nextSteps: [
      { label: "Start at Command Center", href: "/command-center" },
      { label: "Browse Marketplace", href: "/marketplace" },
    ],
  },
};

export function getScreenGuide(pathname: string): ScreenGuide {
  if (SCREEN_GUIDES[pathname]) return SCREEN_GUIDES[pathname];
  const prefixMatch = Object.keys(SCREEN_GUIDES).find(
    (key) => key !== "/" && pathname.startsWith(`${key}/`),
  );
  return prefixMatch ? SCREEN_GUIDES[prefixMatch] : SCREEN_GUIDES["/command-center"];
}

export const ALL_SCREEN_GUIDES: ScreenGuide[] = Object.values(SCREEN_GUIDES);
