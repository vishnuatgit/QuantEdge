# QuantEdge — Financial Data Visualization & Formatting

## Number & Currency Standards (`frontend/src/lib/format.ts`)
- **Primary Currency:** Indian Rupee (`INR` / `₹`), formatted with Indian numbering system (`en-IN`):
  - Full capital: `₹10,00,000.00`
  - Signed P&L: `+₹12,450.00` / `−₹4,210.50`
  - Compact chart ticks: `₹10.0L`, `₹1.2Cr`
- **Percentages:** Explicit sign on deltas/returns (`+2.45%`, `−1.80%`), unsigned on weights/exposure (`64.2%`).
- **Tabular Numerals:** Apply `.num` (`font-variant-numeric: tabular-nums`) to **every** price, quantity, P&L, ratio, and axis tick so digits align vertically across rows.

## Chart Selection Matrix
| Analytical Question | Chart Type | Component |
| --- | --- | --- |
| Portfolio / Strategy growth vs NIFTY 50 | Rebased Area / Line Chart | `EquityCurveChart` |
| Peak-to-trough underwater risk | Negative Area Chart (`#EF6464`) | `DrawdownChart` |
| Daily session returns / return distribution | Signed Bar Chart (`#32C48D` / `#EF6464`) | `PerformanceChart` (`variant="bar"`) |
| Capital / Asset class split | Donut Allocation Chart | `AllocationChart` |
| Cross-asset correlation / Monthly returns | Matrix Heatmap | `CorrelationHeatmap` / `MonthlyReturnsHeatmap` |
| Options expiry P&L across ±12% spot | Area Payoff Chart with `y=0` reference line | Recharts `AreaChart` (`/marketplace`) |

## Anti-Distortion & Provenance Rules
1. **Visible Legends (No Hover-Only):** `EquityCurveChart` renders an explicit inline legend (`Portfolio (Simulated)` solid line vs `NIFTY 50 (Rebased)` dashed `#7194FF`).
2. **Rebased Benchmarks:** Always rebase benchmarks to the visible window's starting equity so visual slopes reflect true relative return.
3. **Mandatory Provenance Badges:** Clearly display `SIMULATED`, `IMPORTED` (e.g., split-adjusted `kaggle:rohanrao/nifty50-stock-market-data`), `ANALYTICAL_BLACK_SCHOLES`, or `UNSUBSCRIBED` — never imply synthetic data is a live NSE/BSE feed.
4. **Honest Empty States:** When a series has 0 points, render a clear dashed message rather than a blank canvas.
5. **High-Contrast Axes:** Gridlines `#28364A` at `55%` opacity; axis tick labels `#93A7C0` (`≥ 5.8:1` on `#151F30`).
6. **Zero Entrance Animation Lag:** `isAnimationActive={false}` keeps rapid period/strategy switching instantaneous.
