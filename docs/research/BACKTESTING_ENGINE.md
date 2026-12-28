# QuantEdge — Backtesting Engine (`backend/app/backtesting/engine.py`)

## 1. Execution-Price Convention (Zero Look-Ahead)
1. Bars are processed strictly in chronological order.
2. Technical indicators (`sma`, `ema`, `rsi`, `bollinger_bands`, `macd`, `donchian_channels` shifted by 1 bar, `atr`) use only data at indices `<= t`.
3. A signal generated at bar `t` close is queued and executed at **bar `t+1` OPEN** adjusted for adverse slippage (`slippage_bps`).
4. Intrabar stop-loss and take-profit levels are checked conservatively (stop-loss evaluated before take-profit).
5. Indian statutory & brokerage costs (`calculate_equity_costs`) are deducted on every BUY and SELL fill.

## 2. Computed Metrics
Total Return, CAGR, Sharpe Ratio (India 6.5% T-bill proxy), Sortino Ratio, Maximum Drawdown, Win Rate, Profit Factor, Average Winning Trade, Average Losing Trade, Expectancy, Total Trades, Average Holding Period, Market Exposure, and Annualized Volatility.

## 3. Statistical Validation & Overfitting Detection
- **In-Sample / Out-of-Sample Split:** Chronological 70% / 30% evaluation.
- **Walk-Forward Validation:** 3 sequential rolling folds.
- **Parameter Sensitivity:** Perturbs primary indicator parameter around baseline.
- **Monte Carlo Trade Resampling:** 300 trade-sequence shuffles producing 5th/50th/95th percentile equity & 95th percentile drawdown.
- **Overfitting Warnings:** Flags low trade counts (`< 10`), IS→OOS Sharpe collapse, and drawdowns exceeding `20%`.

> *Disclaimer: Backtest metrics are statistical estimates over historical/sample bars and never guarantee future performance.*
