# QuantEdge — Risk Management (`backend/app/risk/manager.py`)

## 1. Pre-Trade Operational & Portfolio Controls
Executed synchronously BEFORE every simulated order fill:
- **Emergency Kill Switch:** Immediately halts all new simulated orders when active.
- **Daily Loss Limit:** Default `₹10,000` realized daily loss cap blocks new BUY entries once reached.
- **Cash Sufficiency:** Requires `notional + estimated statutory costs <= available_cash`.
- **Max Open Positions:** Default `10` concurrent open equity positions.
- **Max Portfolio Exposure:** Default `70%` of total equity deployed in open positions.
- **Risk Per Trade:** Default `0.5%` of account equity used in strategy position sizing.

All limits are configurable via `PATCH /api/v1/risk/config`.

## 2. Portfolio Risk Analytics
Computed dynamically from open positions and historical return streams:
- Portfolio Exposure %, Herfindahl–Hirschman Concentration Index (HHI), Top-3 weight
- Annualized Volatility, Maximum Drawdown, Sharpe Ratio
- Historical Daily Value at Risk (VaR 95%) in % and INR
- Conditional Value at Risk / Expected Shortfall (CVaR 95%) in % and INR
- Pairwise Cross-Asset Correlation Matrix
