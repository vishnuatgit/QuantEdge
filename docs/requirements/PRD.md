# QuantEdge — Product Requirements Document (PRD)

## 1. Product Vision
**"Think Quantitatively. Trade Systematically."**  
QuantEdge unifies Indian market intelligence, visual & Python strategy development, event-driven backtesting, experiment tracking, ₹10 lakh paper trading, and risk management into one dark institutional terminal.

## 2. Core User Journeys (Implemented & Verified)
1. **Account & Portfolio Monitoring:** View the ₹10,00,000 INR paper account (`Asia/Kolkata`), available cash, invested capital, realized/unrealized P&L, statutory trading costs, and real-time ledger reconciliation status.
2. **Market Data & CSV Ingestion:** Browse NSE/BSE equities and indices (`NSE:RELIANCE`, `BSE:500325`, `NSE:NIFTY50`, `BSE:SENSEX`), inspect provider subscription status, or upload validated OHLCV CSV datasets.
3. **Strategy Lifecycle:** Create/configure one of 5 built-in strategies (`EMA Crossover`, `RSI Mean Reversion`, `Bollinger Band Reversal`, `MACD Momentum`, `Donchian Breakout`) or visual rules, progressing strictly through `draft → validated → backtested → approved → paper_trading → paused → archived`.
4. **Backtesting & Experiment Tracking:** Execute chronological Python backtests with IS/OOS splits, 3-fold walk-forward validation, parameter sensitivity, Monte Carlo resampling, and overfitting warnings; persist and compare runs in Experiment Tracking.
5. **Simulated Paper Execution & Kill Switch:** Submit MARKET/LIMIT/STOP orders, enforce pre-trade risk limits (`0.5%` risk/trade, `₹10,000` daily loss limit, max `10` positions, `70%` max exposure), inspect fills and ledger entries, and toggle the emergency kill switch.

## 3. Application Pages (19 Modules)
Command Center, Markets, Watchlists, Strategy Lab, Strategy Library, Backtesting Studio, Experiment Tracking, Research Workspace, Portfolio Overview, Positions, Orders, Execution Center, Risk Analytics, Performance, Trading Journal, Data Sources, Integrations, Notifications, Settings, and Developer API.
