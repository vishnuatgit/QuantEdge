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

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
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

export const quantEdgeApi = {
  health: () => request<{ status: string; service: string; currency: string; timezone: string }>("/health"),
  getPaperAccount: () => request<PaperAccountSnapshot>("/paper/account"),
  getPaperPositions: () => request<{ positions: Record<string, unknown>[] }>("/paper/positions"),
  getPaperOrders: () => request<{ orders: Record<string, unknown>[] }>("/paper/orders"),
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
  evaluateStrategies: () =>
    request<{ evaluated_strategies: number; executed_orders: Record<string, unknown>[] }>(
      "/paper/evaluate-strategies",
      { method: "POST" },
    ),
  updateRiskConfig: (body: { kill_switch_active?: boolean; daily_loss_limit_inr?: number }) =>
    request<PaperAccountSnapshot>("/risk/config", { method: "PATCH", body: JSON.stringify(body) }),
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
