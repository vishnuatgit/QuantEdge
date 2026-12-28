/* -------------------------------------------------------------------------- */
/*  Strategy, backtest & research types                                       */
/* -------------------------------------------------------------------------- */

export type StrategyCategory =
  | "Momentum"
  | "Mean Reversion"
  | "Trend Following"
  | "Volatility"
  | "Statistical Arbitrage"
  | "Rotation";

export type StrategyStatus = "active" | "paused" | "backtesting" | "draft" | "archived";

export type StrategyHealth = "healthy" | "degraded" | "halted" | "idle";

export type Timeframe = "1m" | "5m" | "15m" | "1H" | "4H" | "1D" | "1W";

export interface Strategy {
  id: string;
  name: string;
  category: StrategyCategory;
  description: string;
  universe: string;
  symbols: string[];
  timeframe: Timeframe;
  status: StrategyStatus;
  health: StrategyHealth;
  /** Historical simulated (backtest) return over the research window. */
  simulatedReturn: number;
  sharpe: number;
  maxDrawdown: number;
  winRate: number;
  totalTrades: number;
  signalsToday: number;
  lastModified: string;
  author: string;
  tags: string[];
  /** Created in this browser session via the Strategy Lab. */
  isUserCreated?: boolean;
}

/* ---------------------------- Condition builder --------------------------- */

export type IndicatorKey =
  | "PRICE"
  | "RSI"
  | "SMA"
  | "EMA"
  | "MACD"
  | "MACD_SIGNAL"
  | "BB_UPPER"
  | "BB_LOWER"
  | "ATR"
  | "VOLUME"
  | "VWAP"
  | "ADX";

export type ComparisonOperator =
  | "lt"
  | "lte"
  | "gt"
  | "gte"
  | "eq"
  | "crosses_above"
  | "crosses_below";

export type LogicalOperator = "AND" | "OR";

export type ConditionOperand =
  | { kind: "value"; value: number }
  | { kind: "indicator"; indicator: IndicatorKey; period?: number };

export interface Condition {
  id: string;
  /** Joins this condition to the previous one (ignored for the first row). */
  join: LogicalOperator;
  left: { indicator: IndicatorKey; period?: number };
  operator: ComparisonOperator;
  right: ConditionOperand;
}

export type SignalAction = "BUY" | "SELL" | "EXIT_LONG" | "EXIT_SHORT";

export interface RuleSet {
  conditions: Condition[];
  action: SignalAction;
}

export type PositionSizingMethod =
  | "percent_equity"
  | "fixed_quantity"
  | "volatility_target"
  | "kelly_fraction";

export interface RiskParameters {
  stopLossPct: number;
  takeProfitPct: number;
  trailingStop: boolean;
  maxOpenPositions: number;
  maxDailyLossPct: number;
  maxPositionPct: number;
}

/* -------------------------------- Backtest -------------------------------- */

export interface BacktestConfig {
  strategyId: string;
  symbol: string;
  startingCapital: number;
  startDate: string;
  endDate: string;
  timeframe: Timeframe;
  commissionBps: number;
  slippageBps: number;
  benchmark: string;
}

export interface BacktestMetrics {
  totalReturn: number;
  cagr: number;
  sharpe: number;
  sortino: number;
  maxDrawdown: number;
  winRate: number;
  profitFactor: number;
  totalTrades: number;
  avgTradeReturn: number;
  avgHoldingDays: number;
  volatility: number;
  calmar: number;
  exposure: number;
  bestTrade: number;
  worstTrade: number;
}

export interface BacktestTrade {
  id: string;
  side: "LONG" | "SHORT";
  entryDate: string;
  exitDate: string;
  entryPrice: number;
  exitPrice: number;
  quantity: number;
  pnl: number;
  returnPct: number;
  holdingDays: number;
}

export interface BacktestSeriesPoint {
  date: string;
  equity: number;
  benchmark: number;
  drawdown: number;
}

export interface BacktestResult {
  config: BacktestConfig;
  metrics: BacktestMetrics;
  series: BacktestSeriesPoint[];
  trades: BacktestTrade[];
  monthly: MonthlyReturn[];
  generatedAt: string;
}

export interface MonthlyReturn {
  year: number;
  /** 0-11 */
  month: number;
  value: number;
}
