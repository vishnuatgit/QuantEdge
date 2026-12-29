/**
 * QuantEdge Backend API Client.
 * Talks to the FastAPI service at NEXT_PUBLIC_API_BASE_URL (default http://localhost:8000/api/v1).
 */

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000/api/v1";

export class ApiError extends Error {
  status: number;
  detail: unknown;

  constructor(status: number, message: string, detail?: unknown) {
    super(message);
    this.status = status;
    this.detail = detail;
  }
}

let _authUserId = "usr-admin";
let _authWorkspaceId = "ws-personal";

export function setApiAuthContext(userId: string, workspaceId: string): void {
  _authUserId = userId || "usr-admin";
  _authWorkspaceId = workspaceId || "ws-personal";
}

export function getApiAuthContext(): { userId: string; workspaceId: string } {
  return { userId: _authUserId, workspaceId: _authWorkspaceId };
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      "X-User-Id": _authUserId,
      "X-Workspace-Id": _authWorkspaceId,
      ...(init?.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const msg =
      typeof data?.detail === "string"
        ? data.detail
        : data?.detail?.reason ?? `API request failed (${res.status})`;
    throw new ApiError(res.status, msg, data?.detail);
  }
  return data as T;
}

export interface PaperAccountSnapshot {
  account_id: string;
  name: string;
  account_type: string;
  currency: string;
  timezone: string;
  initial_capital: number;
  available_cash: number;
  reserved_capital: number;
  invested_capital: number;
  market_value: number;
  realized_pnl: number;
  unrealized_pnl: number;
  total_trading_costs: number;
  net_pnl: number;
  total_equity: number;
  total_return_pct: number;
  drawdown_pct: number;
  open_positions_count: number;
  exposure_pct: number;
  risk_limits: {
    risk_per_trade_pct: number;
    daily_loss_limit_inr: number;
    max_open_positions: number;
    max_portfolio_exposure_pct: number;
    kill_switch_active: boolean;
  };
  reconciliation: {
    reconciled: boolean;
    ledger_entries_count: number;
    equity_discrepancy_inr: number;
    cash_discrepancy_inr: number;
  };
}

export interface BackendProviderMeta {
  id: string;
  name: string;
  configured: boolean;
  requires_subscription: boolean;
  supported_exchanges: string[];
  supported_frequencies: string[];
  source_type: string;
  docs_url: string;
  status_message: string;
}

export interface BackendBacktestResponse {
  run_id: string;
  strategy_id: string;
  strategy_name: string;
  instrument_id: string;
  data_provider: string;
  data_source_type: string;
  execution_convention: string;
  statistical_disclaimer: string;
  metrics: {
    initial_capital: number;
    final_equity: number;
    total_return: number;
    cagr: number;
    sharpe_ratio: number;
    sortino_ratio: number;
    max_drawdown: number;
    win_rate: number;
    profit_factor: number;
    avg_winning_trade: number;
    avg_losing_trade: number;
    expectancy: number;
    total_trades: number;
    avg_holding_period: number;
    exposure: number;
    annualized_volatility: number;
  };
  equity_curve: { date: string; equity: number; benchmark: number; drawdown: number; close: number }[];
  daily_returns: { date: string; return: number }[];
  monthly_returns: { year: number; month: number; value: number }[];
  trades: {
    id: string;
    side: string;
    entry_date: string;
    exit_date: string;
    entry_price: number;
    exit_price: number;
    quantity: number;
    gross_pnl: number;
    costs: number;
    net_pnl: number;
    return_pct: number;
    holding_bars: number;
    exit_reason: string;
  }[];
  validation: {
    in_sample?: { start_date: string; end_date: string; total_return: number; sharpe_ratio: number; trades: number };
    out_of_sample?: { start_date: string; end_date: string; total_return: number; sharpe_ratio: number; trades: number };
    walk_forward?: { fold: number; start_date: string; end_date: string; total_return: number; sharpe_ratio: number; trades: number }[];
    parameter_sensitivity?: { label: string; total_return: number; sharpe_ratio: number; max_drawdown: number; total_trades: number }[];
    monte_carlo?: {
      simulations: number;
      p5_final_equity: number;
      p50_final_equity: number;
      p95_final_equity: number;
      p95_max_drawdown: number;
      note: string;
    };
  };
  warnings: string[];
}

export interface BackendExperimentSummary {
  run_id: string;
  strategy_id: string;
  strategy_name: string;
  instrument_id: string;
  symbol: string;
  timeframe: string;
  data_provider: string;
  data_source_type: string;
  start_date: string;
  end_date: string;
  initial_capital: number;
  metrics: Record<string, number>;
  warnings: string[];
  trades_count: number;
  created_at: string;
}

export interface BackendStrategy {
  id: string;
  workspace_id: string;
  name: string;
  strategy_key: string;
  category: string;
  description: string;
  exchange: string;
  universe: string[];
  timeframe: string;
  parameters: Record<string, unknown>;
  entry_rules: Record<string, unknown>[];
  exit_rules: Record<string, unknown>[];
  stop_loss_pct: number;
  take_profit_pct: number;
  risk_per_trade_pct: number;
  max_positions: number;
  lifecycle_status: string;
  last_backtest_metrics: Record<string, number> | null;
  updated_at: string | null;
}

export interface BackendPosition {
  id: number;
  instrument_id: string;
  symbol: string;
  exchange: string;
  quantity: number;
  avg_entry_price: number;
  last_price: number;
  market_value: number;
  cost_basis: number;
  unrealized_pnl: number;
  return_pct: number;
  realized_pnl: number;
  strategy_id: string | null;
}

export interface BackendOrder {
  id: string;
  instrument_id: string;
  symbol: string;
  exchange: string;
  side: "BUY" | "SELL";
  order_type: "MARKET" | "LIMIT" | "STOP" | "STOP_LIMIT";
  quantity: number;
  filled_quantity: number;
  limit_price: number | null;
  stop_price: number | null;
  avg_fill_price: number | null;
  status: "OPEN" | "PARTIALLY_FILLED" | "FILLED" | "CANCELLED" | "REJECTED";
  rejection_reason: string | null;
  strategy_id: string | null;
  data_source_type: string;
  created_at: string;
}

export interface BackendRiskAnalytics {
  account_id: string;
  currency: string;
  exposure_pct: number;
  concentration_hhi: number;
  top3_weight_pct: number;
  annualized_volatility: number;
  max_drawdown: number;
  sharpe_ratio: number;
  daily_var_95_pct: number;
  daily_var_95_inr: number;
  daily_cvar_95_pct: number;
  daily_cvar_95_inr: number;
  positions_concentration: { symbol: string; weight_pct: number }[];
  correlation: { symbols: string[]; matrix: number[][] };
  risk_limits: PaperAccountSnapshot["risk_limits"];
}

export interface BackendJournalEntry {
  id: string;
  workspace_id: string;
  title: string;
  symbol: string;
  strategy_id: string;
  side: "BUY" | "SELL";
  entry_date: string;
  exit_date: string | null;
  entry_price: number;
  exit_price: number | null;
  quantity: number;
  outcome: "win" | "loss" | "breakeven" | "open";
  pnl: number | null;
  tags: string[];
  notes: string;
  lessons: string;
  rating: number;
  created_at: string;
}

export const quantEdgeApi = {
  health: () => request<{ status: string; service: string; currency: string; timezone: string }>("/health"),
  getPaperAccount: () => request<PaperAccountSnapshot>("/paper/account"),
  getPaperLedger: (limit = 100) =>
    request<{ account_id: string; entries: Record<string, unknown>[] }>(`/paper/ledger?limit=${limit}`),
  getPaperPositions: () => request<{ positions: BackendPosition[] }>("/paper/positions"),
  getPaperOrders: () => request<{ orders: BackendOrder[] }>("/paper/orders"),
  getPaperExecutions: () => request<{ executions: Record<string, unknown>[] }>("/paper/executions"),
  placePaperOrder: (body: {
    instrument_id: string;
    side: "BUY" | "SELL";
    order_type: "MARKET" | "LIMIT" | "STOP" | "STOP_LIMIT";
    quantity: number;
    limit_price?: number;
    stop_price?: number;
    strategy_id?: string;
    provider_id?: string;
  }) => request<Record<string, unknown>>("/paper/orders", { method: "POST", body: JSON.stringify(body) }),
  cancelPaperOrder: (orderId: string) =>
    request<{ id: string; status: string }>(`/paper/orders/${encodeURIComponent(orderId)}`, { method: "DELETE" }),
  matchPaperOrders: (body?: { provider_id?: string; shock_bps?: number; price_overrides?: Record<string, number> }) =>
    request<{
      account_id: string;
      positions_revalued: number;
      matched_orders: Record<string, unknown>[];
      remaining_open_orders: number;
      account: PaperAccountSnapshot;
    }>("/paper/match-orders", { method: "POST", body: JSON.stringify(body ?? {}) }),
  evaluateStrategies: () =>
    request<{ evaluated_strategies: number; executed_orders: Record<string, unknown>[] }>(
      "/paper/evaluate-strategies",
      { method: "POST" },
    ),
  getRiskAnalytics: (providerId = "quantedge_sample") =>
    request<BackendRiskAnalytics>(`/risk/analytics?provider_id=${encodeURIComponent(providerId)}`),
  updateRiskConfig: (body: {
    kill_switch_active?: boolean;
    daily_loss_limit_inr?: number;
    risk_per_trade_pct?: number;
    max_open_positions?: number;
    max_portfolio_exposure_pct?: number;
  }) => request<PaperAccountSnapshot>("/risk/config", { method: "PATCH", body: JSON.stringify(body) }),
  listStrategies: () => request<{ strategies: BackendStrategy[] }>("/strategies"),
  createStrategy: (body: Record<string, unknown>) =>
    request<BackendStrategy>("/strategies", { method: "POST", body: JSON.stringify(body) }),
  updateStrategyLifecycle: (strategyId: string, targetStatus: string) =>
    request<BackendStrategy>(`/strategies/${encodeURIComponent(strategyId)}/lifecycle`, {
      method: "PATCH",
      body: JSON.stringify({ target_status: targetStatus }),
    }),
  listJournal: () => request<{ entries: BackendJournalEntry[] }>("/journal"),
  createJournalEntry: (body: Record<string, unknown>) =>
    request<{ id: string; title: string; created_at: string }>("/journal", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  deleteJournalEntry: (entryId: string) =>
    request<{ id: string; deleted: boolean }>(`/journal/${encodeURIComponent(entryId)}`, {
      method: "DELETE",
    }),
  getProviders: () => request<{ providers: BackendProviderMeta[] }>("/market-data/providers"),
  importCsv: (instrumentId: string, timeframe: string, file: File) => {
    const fd = new FormData();
    fd.append("instrument_id", instrumentId);
    fd.append("timeframe", timeframe);
    fd.append("file", file);
    return request<{ inserted_rows: number; skipped_duplicates: number; data_source_type: string }>(
      "/market-data/import-csv",
      { method: "POST", body: fd },
    );
  },
  runBacktest: (body: Record<string, unknown>) =>
    request<BackendBacktestResponse>("/backtests/run", { method: "POST", body: JSON.stringify(body) }),
  runPortfolioBacktest: (body: Record<string, unknown>) =>
    request<{
      strategy_key: string;
      data_source_type: string;
      start_date: string;
      end_date: string;
      metrics: Record<string, number>;
      equity_curve: { date: string; equity: number; benchmark: number; drawdown: number }[];
      trades: Record<string, unknown>[];
      statistical_disclaimer: string;
    }>("/backtests/portfolio", { method: "POST", body: JSON.stringify(body) }),
  runEnsemble: (body: Record<string, unknown>) =>
    request<{
      methodology: string;
      disclaimer: string;
      metrics: Record<string, number>;
      sleeves: {
        name: string;
        strategy_key: string;
        weight_pct: number;
        allocated_capital_inr: number;
        ending_equity_inr: number;
        net_pnl_inr: number;
        total_return: number;
        sharpe_ratio: number;
        max_drawdown: number;
        trades: number;
      }[];
      equity_curve: { date: string; equity: number; benchmark: number; drawdown: number }[];
    }>("/research/ensemble", { method: "POST", body: JSON.stringify(body) }),
  optimizeParameters: (body: Record<string, unknown>) =>
    request<{
      strategy_key: string;
      methodology: string;
      recommended_parameters: Record<string, number>;
      candidates: Record<string, unknown>[];
    }>("/research/optimize", { method: "POST", body: JSON.stringify(body) }),
  listExperiments: () => request<{ experiments: BackendExperimentSummary[] }>("/backtests"),
};
