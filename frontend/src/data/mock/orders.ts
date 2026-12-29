import type { ActivityItem, Execution, Order } from "@/types";

/**
 * Simulated order book, executions and activity feed — DEMO (100% INR · NSE / MCX).
 * Read-only demonstration records; no orders are routed to any brokerage.
 */
export const ORDERS: Order[] = [
  { id: "ORD-261228-019", symbol: "RELIANCE", side: "BUY", type: "LIMIT", quantity: 80, filledQuantity: 0, price: 2925.0, status: "open", timeInForce: "DAY", strategyId: "stg-momentum-breakout", timestamp: "2026-12-28T14:42:18+05:30", venue: "NSE (Paper)", note: "Pullback entry to breakout shelf" },
  { id: "ORD-261228-018", symbol: "HDFCBANK", side: "SELL", type: "LIMIT", quantity: 120, filledQuantity: 45, price: 1722.5, avgFillPrice: 1722.5, status: "partially_filled", timeInForce: "DAY", strategyId: "stg-mean-reversion", timestamp: "2026-12-28T14:15:04+05:30", venue: "NSE (Paper)", note: "Partial VWAP reversion target" },
  { id: "ORD-261228-017", symbol: "MARUTI", side: "BUY", type: "STOP_LIMIT", quantity: 12, filledQuantity: 0, price: 11310.0, status: "open", timeInForce: "GTC", strategyId: "stg-it-momentum", timestamp: "2026-12-28T13:50:11+05:30", venue: "NSE (Paper)", note: "Add on range expansion" },
  { id: "ORD-261228-016", symbol: "ICICIBANK", side: "BUY", type: "MARKET", quantity: 150, filledQuantity: 150, price: 1281.4, avgFillPrice: 1281.65, status: "filled", timeInForce: "IOC", strategyId: "stg-momentum-breakout", timestamp: "2026-12-28T12:18:45+05:30", venue: "NSE (Paper)" },
  { id: "ORD-261228-015", symbol: "NIFTYBEES", side: "BUY", type: "MARKET", quantity: 400, filledQuantity: 400, price: 267.9, avgFillPrice: 267.95, status: "filled", timeInForce: "DAY", strategyId: "stg-volatility-breakout", timestamp: "2026-12-28T11:04:12+05:30", venue: "NSE (Paper)" },
  { id: "ORD-261228-014", symbol: "INFY", side: "BUY", type: "LIMIT", quantity: 100, filledQuantity: 100, price: 1868.0, avgFillPrice: 1867.4, status: "filled", timeInForce: "DAY", strategyId: "stg-ma-crossover", timestamp: "2026-12-28T10:22:39+05:30", venue: "NSE (Paper)" },
  { id: "ORD-261228-013", symbol: "TCS", side: "SELL", type: "STOP", quantity: 40, filledQuantity: 0, price: 4080.0, status: "cancelled", timeInForce: "DAY", strategyId: "stg-rsi-reversal", timestamp: "2026-12-28T09:55:02+05:30", venue: "NSE (Paper)", note: "Cancelled after strategy pause" },
  { id: "ORD-261227-012", symbol: "GOLD", side: "BUY", type: "MARKET", quantity: 2, filledQuantity: 2, price: 77480.0, avgFillPrice: 77505.0, status: "filled", timeInForce: "IOC", strategyId: "stg-mcx-trend", timestamp: "2026-12-27T21:14:28+05:30", venue: "MCX (Paper)" },
  { id: "ORD-261227-011", symbol: "CRUDEOIL", side: "SELL", type: "LIMIT", quantity: 5, filledQuantity: 0, price: 6180.0, status: "cancelled", timeInForce: "GTC", strategyId: "stg-mcx-trend", timestamp: "2026-12-27T18:40:10+05:30", venue: "MCX (Paper)", note: "Replaced by trailing stop rule" },
  { id: "ORD-261226-010", symbol: "AXISBANK", side: "BUY", type: "LIMIT", quantity: 100, filledQuantity: 100, price: 1085.0, avgFillPrice: 1084.6, status: "filled", timeInForce: "DAY", strategyId: "stg-mean-reversion", timestamp: "2026-12-26T14:15:33+05:30", venue: "NSE (Paper)" },
  { id: "ORD-261226-009", symbol: "BANKBEES", side: "BUY", type: "MARKET", quantity: 150, filledQuantity: 150, price: 525.4, avgFillPrice: 525.6, status: "filled", timeInForce: "DAY", strategyId: "stg-volatility-breakout", timestamp: "2026-12-26T13:05:19+05:30", venue: "NSE (Paper)" },
  { id: "ORD-261224-008", symbol: "SBIN", side: "SELL", type: "LIMIT", quantity: 300, filledQuantity: 300, price: 822.0, avgFillPrice: 822.15, status: "filled", timeInForce: "DAY", strategyId: "stg-mean-reversion", timestamp: "2026-12-24T15:10:08+05:30", venue: "NSE (Paper)" },
  { id: "ORD-261224-007", symbol: "LT", side: "BUY", type: "LIMIT", quantity: 60, filledQuantity: 0, price: 3580.0, status: "cancelled", timeInForce: "DAY", strategyId: "stg-momentum-breakout", timestamp: "2026-12-24T13:20:44+05:30", venue: "NSE (Paper)", note: "Unfilled at session close" },
  { id: "ORD-261223-006", symbol: "WIPRO", side: "BUY", type: "LIMIT", quantity: 350, filledQuantity: 350, price: 305.5, avgFillPrice: 305.2, status: "filled", timeInForce: "DAY", strategyId: "stg-it-momentum", timestamp: "2026-12-23T11:30:12+05:30", venue: "NSE (Paper)" },
];

export const EXECUTIONS: Execution[] = [
  { id: "EXE-9048", orderId: "ORD-261228-018", symbol: "HDFCBANK", side: "SELL", quantity: 45, price: 1722.5, slippageBps: -0.4, latencyMs: 18, strategyId: "stg-mean-reversion", timestamp: "2026-12-28T14:15:06+05:30", venue: "NSE (Paper)" },
  { id: "EXE-9047", orderId: "ORD-261228-016", symbol: "ICICIBANK", side: "BUY", quantity: 150, price: 1281.65, slippageBps: 1.9, latencyMs: 24, strategyId: "stg-momentum-breakout", timestamp: "2026-12-28T12:18:45+05:30", venue: "NSE (Paper)" },
  { id: "EXE-9046", orderId: "ORD-261228-015", symbol: "NIFTYBEES", side: "BUY", quantity: 400, price: 267.95, slippageBps: 1.8, latencyMs: 16, strategyId: "stg-volatility-breakout", timestamp: "2026-12-28T11:04:12+05:30", venue: "NSE (Paper)" },
  { id: "EXE-9045", orderId: "ORD-261228-014", symbol: "INFY", side: "BUY", quantity: 100, price: 1867.4, slippageBps: -3.2, latencyMs: 21, strategyId: "stg-ma-crossover", timestamp: "2026-12-28T10:22:41+05:30", venue: "NSE (Paper)" },
  { id: "EXE-9044", orderId: "ORD-261227-012", symbol: "GOLD", side: "BUY", quantity: 2, price: 77505.0, slippageBps: 3.2, latencyMs: 32, strategyId: "stg-mcx-trend", timestamp: "2026-12-27T21:14:29+05:30", venue: "MCX (Paper)" },
  { id: "EXE-9043", orderId: "ORD-261226-010", symbol: "AXISBANK", side: "BUY", quantity: 100, price: 1084.6, slippageBps: -2.1, latencyMs: 22, strategyId: "stg-mean-reversion", timestamp: "2026-12-26T14:15:34+05:30", venue: "NSE (Paper)" },
  { id: "EXE-9042", orderId: "ORD-261226-009", symbol: "BANKBEES", side: "BUY", quantity: 150, price: 525.6, slippageBps: 1.3, latencyMs: 20, strategyId: "stg-volatility-breakout", timestamp: "2026-12-26T13:05:20+05:30", venue: "NSE (Paper)" },
  { id: "EXE-9041", orderId: "ORD-261224-008", symbol: "SBIN", side: "SELL", quantity: 300, price: 822.15, slippageBps: -1.8, latencyMs: 19, strategyId: "stg-mean-reversion", timestamp: "2026-12-24T15:10:09+05:30", venue: "NSE (Paper)" },
];

export const RECENT_ACTIVITY: ActivityItem[] = [
  { id: "act-1", kind: "order", title: "Limit buy staged · RELIANCE", detail: "80 qty @ ₹2,925.00 via Momentum Breakout (Paper)", timestamp: "2026-12-28T14:42:18+05:30", href: "/orders" },
  { id: "act-2", kind: "fill", title: "Partial fill · HDFCBANK", detail: "45 / 120 qty sold @ ₹1,722.50 · Mean Reversion", timestamp: "2026-12-28T14:15:06+05:30", href: "/execution" },
  { id: "act-3", kind: "risk", title: "MCX Gold volatility elevated", detail: "GOLD 30d realised vol crossed 20% threshold", timestamp: "2026-12-28T13:10:00+05:30", href: "/risk" },
  { id: "act-4", kind: "backtest", title: "Demo backtest completed", detail: "Statistical Arbitrage · HDFCBANK/ICICIBANK · Sharpe 2.05", timestamp: "2026-12-28T12:45:00+05:30", href: "/backtesting" },
  { id: "act-5", kind: "fill", title: "Simulated fill · ICICIBANK", detail: "150 qty bought @ ₹1,281.65 (+1.9 bps slippage)", timestamp: "2026-12-28T12:18:45+05:30", href: "/execution" },
  { id: "act-6", kind: "signal", title: "Breakout signal · NIFTYBEES", detail: "Opening-range breakout triggered 400 qty entry", timestamp: "2026-12-28T11:04:10+05:30", href: "/strategies" },
  { id: "act-7", kind: "system", title: "RSI Reversal paused", detail: "Strategy paused after elevated whipsaw in IT sector", timestamp: "2026-12-28T09:55:00+05:30", href: "/strategies" },
];
