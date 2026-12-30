/**
 * QuantEdge Backend API Client.
 * Talks to the FastAPI service via same-origin `/api/v1` by default (proxied by Next.js
 * rewrites locally or nginx in unified single-container deployments), or an explicit
 * NEXT_PUBLIC_API_BASE_URL when hosted on a separate origin.
 */

function normalizeApiBaseUrl(raw?: string): string {
  const trimmed = (raw ?? "").trim().replace(/\/+$/, "");
  if (!trimmed || trimmed === "same-origin" || trimmed === "/api/v1") return "/api/v1";
  if (trimmed.startsWith("/")) {
    return trimmed.endsWith("/api/v1") ? trimmed : `${trimmed}/api/v1`;
  }
  const withScheme =
    trimmed.startsWith("http://") || trimmed.startsWith("https://")
      ? trimmed
      : `https://${trimmed}`;
  return withScheme.endsWith("/api/v1") ? withScheme : `${withScheme}/api/v1`;
}

export const API_BASE_URL = normalizeApiBaseUrl(process.env.NEXT_PUBLIC_API_BASE_URL);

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
let _accessToken: string | null = null;
let _refreshInFlight: Promise<string | null> | null = null;
let _bootstrapPromise: Promise<AuthSessionPayload | null> | null = null;
let _bootstrapCompleted = false;

export function setApiAuthContext(userId: string, workspaceId: string): void {
  _authUserId = userId || "usr-admin";
  _authWorkspaceId = workspaceId || "ws-personal";
}

const AUTH_CACHE_KEY = "qe_auth_session_v1";

export function cacheAuthSession(payload: AuthSessionPayload | null): void {
  if (typeof window === "undefined") return;
  try {
    if (!payload?.access_token) {
      window.sessionStorage.removeItem(AUTH_CACHE_KEY);
      return;
    }
    window.sessionStorage.setItem(AUTH_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota/privacy mode failures
  }
}

function readCachedAuthSession(): AuthSessionPayload | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(AUTH_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSessionPayload | null;
    const token = parsed?.access_token;
    if (typeof token !== "string") {
      window.sessionStorage.removeItem(AUTH_CACHE_KEY);
      return null;
    }
    const parts = token.split(".");
    if (parts.length !== 3) {
      window.sessionStorage.removeItem(AUTH_CACHE_KEY);
      return null;
    }
    const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
    const claims = JSON.parse(window.atob(padded)) as { exp?: number };
    if (typeof claims.exp !== "number" || claims.exp * 1000 <= Date.now() + 60_000) {
      window.sessionStorage.removeItem(AUTH_CACHE_KEY);
      return null;
    }
    return parsed;
  } catch {
    try {
      window.sessionStorage.removeItem(AUTH_CACHE_KEY);
    } catch {
      // ignore
    }
    return null;
  }
}

export function setApiAccessToken(token: string | null): void {
  _accessToken = token;
  if (token) {
    _bootstrapCompleted = true;
  } else {
    cacheAuthSession(null);
  }
}

export function resetAuthBootstrap(): void {
  _bootstrapCompleted = true;
  _bootstrapPromise = null;
}

export function bootstrapAuthSession(): Promise<AuthSessionPayload | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (_accessToken) {
    _bootstrapCompleted = true;
    return Promise.resolve(null);
  }
  const cached = readCachedAuthSession();
  if (cached?.access_token) {
    _accessToken = cached.access_token;
    if (cached.user?.id && cached.workspace_id) {
      setApiAuthContext(cached.user.id, cached.workspace_id);
    }
    _bootstrapCompleted = true;
    return Promise.resolve(cached);
  }
  if (_bootstrapPromise) return _bootstrapPromise;
  _bootstrapPromise = fetch(`${API_BASE_URL}/auth/refresh`, {
    method: "POST",
    credentials: "include",
    cache: "no-store",
  })
    .then(async (r) => {
      if (!r.ok) {
        cacheAuthSession(null);
        return null;
      }
      const d = (await r.json().catch(() => null)) as AuthSessionPayload | null;
      if (d?.access_token) {
        _accessToken = d.access_token;
        if (d.user?.id && d.workspace_id) {
          setApiAuthContext(d.user.id, d.workspace_id);
        }
        cacheAuthSession(d);
        return d;
      }
      return null;
    })
    .catch(() => null)
    .finally(() => {
      _bootstrapCompleted = true;
      setTimeout(() => {
        _bootstrapPromise = null;
      }, 1000);
    });
  return _bootstrapPromise;
}

export function getApiAccessToken(): string | null {
  return _accessToken;
}

export function getApiAuthContext(): { userId: string; workspaceId: string } {
  return { userId: _authUserId, workspaceId: _authWorkspaceId };
}

async function _trySilentRefresh(): Promise<string | null> {
  if (_refreshInFlight) return _refreshInFlight;
  _refreshInFlight = fetch(`${API_BASE_URL}/auth/refresh`, {
    method: "POST",
    credentials: "include",
    cache: "no-store",
  })
    .then(async (r) => {
      if (!r.ok) {
        _accessToken = null;
        cacheAuthSession(null);
        return null;
      }
      const d = (await r.json().catch(() => null)) as AuthSessionPayload | null;
      const tok = typeof d?.access_token === "string" ? d.access_token : null;
      _accessToken = tok;
      if (tok && d) {
        cacheAuthSession(d);
      } else {
        cacheAuthSession(null);
      }
      return tok;
    })
    .catch(() => null)
    .finally(() => {
      _refreshInFlight = null;
    });
  return _refreshInFlight;
}

async function request<T>(path: string, init?: RequestInit, retried = false): Promise<T> {
  if (
    typeof window !== "undefined" &&
    !path.startsWith("/auth/") &&
    !_accessToken &&
    !_bootstrapCompleted
  ) {
    await bootstrapAuthSession();
  }

  const authHeaders: Record<string, string> = _accessToken
    ? { Authorization: `Bearer ${_accessToken}`, "X-Workspace-Id": _authWorkspaceId }
    : { "X-User-Id": _authUserId, "X-Workspace-Id": _authWorkspaceId };

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      ...authHeaders,
      ...(init?.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });

  if (res.status === 401 && !retried && !path.startsWith("/auth/")) {
    const renewed = await _trySilentRefresh();
    if (renewed) {
      return request<T>(path, init, true);
    }
    if (typeof window !== "undefined" && window.location.pathname !== "/login") {
      window.location.replace("/login");
    }
  }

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

export interface BackendStressScenario {
  scenario: string;
  shock_pct: number;
  pnl_impact_inr: number;
  post_shock_equity_inr: number;
  post_shock_drawdown_pct: number;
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
  stress_tests?: BackendStressScenario[];
  risk_limits: PaperAccountSnapshot["risk_limits"];
}

export interface BackendOrderPreviewResponse {
  instrument_id: string;
  exchange: string;
  side: "BUY" | "SELL";
  order_type: string;
  quantity: number;
  reference_price: number;
  limit_price?: number | null;
  stop_price?: number | null;
  order_notional_inr: number;
  cost_breakdown: {
    brokerage: number;
    stt: number;
    exchange_txn: number;
    sebi_fee: number;
    gst: number;
    stamp_duty: number;
    total: number;
  };
  total_cash_required_inr: number;
  remaining_cash_inr: number;
  projected_exposure_pct: number;
  approved: boolean;
  rejection_reason: string | null;
}

export interface BackendAuditChainStatus {
  workspace_id: string;
  total_entries: number;
  chained_entries: number;
  intact: boolean;
  first_broken_id: number | null;
  latest_hash: string;
}

export interface BackendSecurityPosture {
  app_version: string;
  app_env: string;
  workspace_id: string;
  active_api_keys?: number;
  telemetry?: Record<string, number>;
  layers: { id: string; name: string; status: string }[];
  audit_chain: BackendAuditChainStatus;
  limits: {
    auth_rate_limit_per_minute: number;
    compute_rate_limit_per_minute: number;
    general_api_rate_limit_per_minute: number;
    login_lockout_max_failures: number;
    login_lockout_window_minutes: number;
    max_api_payload_mb: number;
    max_upload_payload_mb: number;
  };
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

async function downloadTextFile(
  path: string,
  fallbackFilename: string,
  retried = false,
): Promise<string> {
  if (typeof window !== "undefined" && !_accessToken && !_bootstrapCompleted) {
    await bootstrapAuthSession();
  }

  const authHeaders: Record<string, string> = _accessToken
    ? { Authorization: `Bearer ${_accessToken}`, "X-Workspace-Id": _authWorkspaceId }
    : { "X-User-Id": _authUserId, "X-Workspace-Id": _authWorkspaceId };

  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: "GET",
    credentials: "include",
    headers: authHeaders,
    cache: "no-store",
  });

  if (res.status === 401 && !retried) {
    const renewed = await _trySilentRefresh();
    if (renewed) {
      return downloadTextFile(path, fallbackFilename, true);
    }
    if (typeof window !== "undefined" && window.location.pathname !== "/login") {
      window.location.replace("/login");
    }
  }
  if (!res.ok) {
    throw new ApiError(res.status, `Export failed (${res.status})`);
  }

  const disposition = res.headers.get("content-disposition") ?? "";
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const filename = match?.[1] ?? fallbackFilename;
  const text = await res.text();
  const blob = new Blob([text], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  return filename;
}

export interface BackendPaperWorkerCycle {
  cycle_id: string;
  timestamp_utc: string;
  lock_backend: string;
  provider_id: string;
  workspaces_processed: number;
  skipped_kill_switch: number;
  positions_revalued: number;
  orders_matched: number;
  strategy_orders_routed: number;
  duration_ms: number;
  skipped_reason: string | null;
}

export interface BackendPaperWorkerStatus {
  running: boolean;
  paused: boolean;
  interval_seconds: number;
  provider_id: string;
  cycles_completed: number;
  last_cycle_at: string | null;
  last_cycle_duration_ms: number | null;
  last_lock_backend: string;
  last_error: string | null;
  recent_cycles: BackendPaperWorkerCycle[];
}

export interface BackendMarketSession {
  timezone: string;
  timestamp_ist: string;
  trading_date: string;
  is_trading_day: boolean;
  holiday_name: string | null;
  nse_equity: string;
  bse_equity: string;
  is_session_open: boolean;
  session_hours: string;
  next_trading_day: string;
  previous_trading_day: string;
}

export interface BackendHoliday {
  date: string;
  name: string;
  weekday: string;
}

export interface BackendMarketCalendarResponse {
  session: BackendMarketSession;
  year: number;
  holidays: BackendHoliday[];
}

export interface BackendBhavcopyImportResponse {
  exchange: string;
  detected_format: string;
  data_provider: string;
  data_source_type: string;
  corporate_actions_applied: boolean;
  inserted_rows: number;
  skipped_duplicates: number;
  unmatched_count: number;
  unmatched_instruments: string[];
  validation_warnings: string[];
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
  cancelAllPaperOrders: () =>
    request<{ account_id: string; cancelled_count: number; cancelled_order_ids: string[] }>(
      "/paper/orders/cancel-all",
      { method: "POST" },
    ),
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
  seedDemoPaper: () =>
    request<{ seeded_orders: string[]; already_seeded?: boolean; account: PaperAccountSnapshot }>(
      "/paper/seed-demo",
      { method: "POST" },
    ),
  resetPaperAccount: () =>
    request<PaperAccountSnapshot>("/paper/reset", { method: "POST" }),
  listIamUsers: () => request<{ users: Record<string, unknown>[] }>("/iam/users"),
  listIamRoles: () =>
    request<{ roles: { id: string; name: string; description: string; permissions: string[] }[] }>(
      "/iam/roles",
    ),
  listIamWorkspaces: () => request<{ workspaces: Record<string, unknown>[] }>("/iam/workspaces"),
  listIamAuditLogs: () => request<{ logs: Record<string, unknown>[] }>("/iam/audit-logs"),
  createIamWorkspace: (body: { name: string; kind: string }) =>
    request<{ id: string; name: string; default_account_id: string }>("/iam/workspaces", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  inviteWorkspaceMember: (
    workspaceId: string,
    body: { email: string; display_name: string; role_id: string },
  ) =>
    request<{ email: string; role_id: string }>(
      `/iam/workspaces/${encodeURIComponent(workspaceId)}/invite`,
      { method: "POST", body: JSON.stringify(body) },
    ),
  getAlgorithmsCatalogue: () =>
    request<{ algorithms: Record<string, unknown>[] }>("/algorithms/catalogue"),
  getMarketplaceTemplates: () =>
    request<{ templates: Record<string, unknown>[] }>("/marketplace/templates"),
  cloneMarketplaceTemplate: (templateId: string) =>
    request<{ id: string; name: string }>(
      `/marketplace/clone/${encodeURIComponent(templateId)}`,
      { method: "POST" },
    ),
  validatePythonStrategy: (source_code: string) =>
    request<{
      valid: boolean;
      errors: string[];
      warnings: string[];
      execution_policy: string;
    }>("/developer/validate-python", {
      method: "POST",
      body: JSON.stringify({ source_code }),
    }),
  saveStrategyVersion: (
    strategyId: string,
    body: { commit_message: string; python_code: string },
  ) =>
    request<{ version_number: number }>(
      `/strategies/${encodeURIComponent(strategyId)}/versions`,
      { method: "POST", body: JSON.stringify(body) },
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
  deleteStrategy: (strategyId: string) =>
    request<{ deleted: boolean; id: string; name: string }>(
      `/strategies/${encodeURIComponent(strategyId)}`,
      { method: "DELETE" },
    ),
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
  getMarketCalendar: (year?: number) =>
    request<BackendMarketCalendarResponse>(
      year ? `/market-data/calendar?year=${year}` : "/market-data/calendar",
    ),
  getOrderbook: (
    instrumentId: string,
    opts?: { orderQty?: number; side?: "BUY" | "SELL"; levels?: number; providerId?: string },
  ) => {
    const q = new URLSearchParams();
    if (opts?.orderQty !== undefined) q.set("order_qty", String(opts.orderQty));
    if (opts?.side) q.set("side", opts.side);
    if (opts?.levels !== undefined) q.set("levels", String(opts.levels));
    if (opts?.providerId) q.set("provider_id", opts.providerId);
    const qs = q.toString();
    return request<BackendOrderbookResponse>(
      `/market-data/orderbook/${encodeURIComponent(instrumentId)}${qs ? `?${qs}` : ""}`,
    );
  },
  getRangeAnalytics: (
    instrumentId: string,
    opts?: { startDate?: string; endDate?: string; provider?: string },
  ) => {
    const q = new URLSearchParams();
    if (opts?.startDate) q.set("start_date", opts.startDate);
    if (opts?.endDate) q.set("end_date", opts.endDate);
    if (opts?.provider) q.set("provider", opts.provider);
    const qs = q.toString();
    return request<BackendRangeAnalyticsResponse>(
      `/market-data/range-analytics/${encodeURIComponent(instrumentId)}${qs ? `?${qs}` : ""}`,
    );
  },
  importBhavcopy: (
    file: File,
    options?: { exchangeHint?: string; tradeDate?: string; applyCorporateActions?: boolean },
  ) => {
    const fd = new FormData();
    fd.append("file", file);
    if (options?.exchangeHint) fd.append("exchange_hint", options.exchangeHint);
    if (options?.tradeDate) fd.append("trade_date", options.tradeDate);
    fd.append("apply_corporate_actions", String(options?.applyCorporateActions ?? true));
    return request<BackendBhavcopyImportResponse>("/market-data/import-bhavcopy", {
      method: "POST",
      body: fd,
    });
  },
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
  /* Market data */
  listInstruments: (params?: { exchange?: string; instrument_type?: string; q?: string }) => {
    const qs = new URLSearchParams();
    if (params?.exchange) qs.set("exchange", params.exchange);
    if (params?.instrument_type) qs.set("instrument_type", params.instrument_type);
    if (params?.q) qs.set("q", params.q);
    return request<{ count: number; instruments: Record<string, unknown>[] }>(
      `/market-data/instruments${qs.toString() ? `?${qs.toString()}` : ""}`,
    );
  },
  getQuotes: (instrumentIds: string[], providerId = "quantedge_sample") =>
    request<{ provider: string; quotes: Record<string, unknown>[] }>(
      `/market-data/quotes?instrument_ids=${encodeURIComponent(instrumentIds.join(","))}&provider_id=${encodeURIComponent(providerId)}`,
    ),
  getHistoricalBars: (instrumentId: string, providerId = "quantedge_sample", timeframe = "1d") =>
    request<{
      instrument_id: string;
      provider: string;
      timeframe: string;
      data_source_type: string;
      count: number;
      bars: { timestamp: string; open: number; high: number; low: number; close: number; volume: number }[];
    }>(
      `/market-data/historical?instrument_id=${encodeURIComponent(instrumentId)}&provider_id=${encodeURIComponent(providerId)}&timeframe=${encodeURIComponent(timeframe)}`,
    ),
  /* Options Analytics (Analytical Black-Scholes) */
  computeOptionGreeks: (body: {
    spot: number;
    strike: number;
    expiry_days: number;
    rate?: number;
    volatility: number;
    option_type: "CE" | "PE";
    market_price?: number;
  }) =>
    request<{
      option_type: string;
      spot: number;
      strike: number;
      price: number;
      delta: number;
      gamma: number;
      theta_daily: number;
      vega_1pct: number;
      rho_1pct: number;
      intrinsic_value: number;
      time_value: number;
      moneyness: string;
      implied_volatility?: number;
      data_source_type: string;
    }>("/options/greeks", { method: "POST", body: JSON.stringify(body) }),
  getOptionChain: (symbol = "NSE:NIFTY50", expiryDays = 14, baseIv = 0.16) =>
    request<{
      symbol: string;
      spot: number;
      atm_strike: number;
      expiry_days: number;
      lot_size: number;
      pcr_oi: number;
      max_pain_strike: number;
      atm_straddle_price?: number;
      expected_move_pts?: number;
      expected_move_pct?: number;
      data_source_type: string;
      disclaimer: string;
      chain: {
        strike: number;
        iv_pct: number;
        ce: { price: number; delta: number; gamma: number; theta_daily: number; vega_1pct: number; oi: number };
        pe: { price: number; delta: number; gamma: number; theta_daily: number; vega_1pct: number; oi: number };
      }[];
    }>(
      `/options/chain?symbol=${encodeURIComponent(symbol)}&expiry_days=${expiryDays}&base_iv=${baseIv}`,
    ),
  analyzeOptionsStrategy: (body: {
    strategy_key: string;
    spot: number;
    expiry_days?: number;
    iv?: number;
    rate?: number;
    lot_size?: number;
  }) =>
    request<{
      strategy_key: string;
      strategy_name: string;
      spot: number;
      atm_strike: number;
      expiry_days: number;
      iv_pct: number;
      lot_size: number;
      legs: { action: string; instrument_type: string; strike: number; lots: number; entry_price: number; delta: number; theta_daily: number }[];
      net_premium_per_lot_inr: number;
      max_profit_inr: number;
      max_loss_inr: number;
      breakevens: number[];
      estimated_margin_inr: number;
      net_greeks: { delta: number; gamma: number; theta_daily: number; vega_1pct: number };
      payoff_curve: { spot: number; pnl_inr: number }[];
      data_source_type: string;
      disclaimer: string;
    }>("/options/analyze", { method: "POST", body: JSON.stringify(body) }),
  /* Python Sandbox & Pairs Research */
  runPythonBacktest: (body: Record<string, unknown>) =>
    request<{
      run_id: string;
      runtime_ms: number;
      isolation: string;
      signal_summary: { buy: number; sell: number };
      logs: string[];
      data_source_type: string;
      metrics: Record<string, number>;
      equity_curve: { date: string; equity: number; benchmark: number; drawdown: number }[];
      trades: Record<string, unknown>[];
      warnings: string[];
    }>("/developer/run-python-backtest", { method: "POST", body: JSON.stringify(body) }),
  listStrategyVersions: (strategyId: string) =>
    request<{
      versions: { id: string; version_number: number; commit_message: string; author_user_id: string; created_at: string }[];
    }>(`/strategies/${encodeURIComponent(strategyId)}/versions`),
  getPairsAnalysis: (symbolA: string, symbolB: string, providerId = "quantedge_sample") =>
    request<{
      symbol_a: string;
      symbol_b: string;
      data_source_type: string;
      hedge_ratio: number;
      correlation: number;
      latest_zscore: number;
      adf_t_stat: number;
      critical_5pct: number;
      is_cointegrated_5pct: boolean;
      half_life_days: number | null;
      spread_series: { idx: number; spread: number; zscore: number }[];
    }>(
      `/research/pairs-analysis?symbol_a=${encodeURIComponent(symbolA)}&symbol_b=${encodeURIComponent(symbolB)}&provider_id=${encodeURIComponent(providerId)}`,
    ),
  runPairsBacktest: (body: {
    symbol_a: string;
    symbol_b: string;
    provider_id?: string;
    initial_capital?: number;
    entry_z?: number;
    exit_z?: number;
    lookback?: number;
  }) =>
    request<{
      symbol_a: string;
      symbol_b: string;
      data_source_type: string;
      metrics: Record<string, number>;
      equity_curve: { date: string; equity: number; benchmark: number; drawdown: number }[];
      trades: Record<string, unknown>[];
      disclaimer: string;
    }>("/research/pairs-backtest", { method: "POST", body: JSON.stringify(body) }),
  /* Workspace-persisted Watchlists, Notes, Notifications, Settings */
  listWatchlists: () =>
    request<{ watchlists: { id: string; name: string; description: string; symbols: string[] }[] }>("/watchlists"),
  createWatchlist: (body: { name: string; description?: string; symbols?: string[] }) =>
    request<{ id: string; name: string; description: string; symbols: string[] }>("/watchlists", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  deleteWatchlist: (id: string) =>
    request<{ id: string; deleted: boolean }>(`/watchlists/${encodeURIComponent(id)}`, { method: "DELETE" }),
  addWatchlistSymbol: (id: string, symbol: string) =>
    request<{ id: string; symbols: string[] }>(`/watchlists/${encodeURIComponent(id)}/symbols`, {
      method: "POST",
      body: JSON.stringify({ symbol }),
    }),
  removeWatchlistSymbol: (id: string, symbol: string) =>
    request<{ id: string; symbols: string[] }>(
      `/watchlists/${encodeURIComponent(id)}/symbols/${encodeURIComponent(symbol)}`,
      { method: "DELETE" },
    ),
  listResearchNotes: () =>
    request<{
      notes: {
        id: string;
        title: string;
        summary: string;
        author: string;
        status: string;
        tags: string[];
        findings: string[];
        cells: number;
        updated_at: string;
      }[];
    }>("/research/notes"),
  createResearchNote: (body: {
    title: string;
    summary: string;
    tags: string[];
    findings: string[];
    status?: string;
    cells?: number;
  }) => request<Record<string, unknown>>("/research/notes", { method: "POST", body: JSON.stringify(body) }),
  deleteResearchNote: (id: string) =>
    request<{ id: string; deleted: boolean }>(`/research/notes/${encodeURIComponent(id)}`, { method: "DELETE" }),
  listNotifications: () =>
    request<{
      notifications: {
        id: string;
        category: string;
        severity: string;
        title: string;
        message: string;
        href: string | null;
        read: boolean;
        timestamp: string;
      }[];
      unread_count: number;
    }>("/notifications"),
  markNotificationRead: (id: string, read = true) =>
    request<{ id: string; read: boolean }>(`/notifications/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify({ read }),
    }),
  markAllNotificationsRead: () =>
    request<{ marked_read: number }>("/notifications/mark-all-read", { method: "POST" }),
  deleteNotification: (id: string) =>
    request<{ id: string; deleted: boolean }>(`/notifications/${encodeURIComponent(id)}`, { method: "DELETE" }),
  getSettings: () =>
    request<{ workspace_id: string; preferences: Record<string, unknown>; integrations: Record<string, unknown> }>(
      "/settings",
    ),
  patchSettings: (body: { preferences?: Record<string, unknown>; integrations?: Record<string, unknown> }) =>
    request<{ workspace_id: string; preferences: Record<string, unknown>; integrations: Record<string, unknown> }>(
      "/settings",
      { method: "PATCH", body: JSON.stringify(body) },
    ),
  /* Self-Hosted Auth (scrypt + HS256 JWT + HttpOnly refresh cookie) */
  authRegister: (body: { display_name: string; email: string; password: string; default_mode?: string }) =>
    request<AuthSessionPayload>("/auth/register", { method: "POST", body: JSON.stringify(body) }),
  authLogin: (body: { email: string; password: string; totp_code?: string }) =>
    request<AuthSessionPayload>("/auth/login", { method: "POST", body: JSON.stringify(body) }),
  auth2faStatus: () =>
    request<{ enabled: boolean; recovery_codes_remaining: number; enabled_at: string | null }>(
      "/auth/2fa/status",
    ),
  auth2faSetup: () =>
    request<{
      secret: string;
      otpauth_uri: string;
      issuer: string;
      account_name: string;
      enabled: boolean;
    }>("/auth/2fa/setup", { method: "POST" }),
  auth2faEnable: (code: string) =>
    request<{ enabled: boolean; recovery_codes: string[] }>("/auth/2fa/enable", {
      method: "POST",
      body: JSON.stringify({ code }),
    }),
  auth2faDisable: (password: string, code: string) =>
    request<{ enabled: boolean }>("/auth/2fa/disable", {
      method: "POST",
      body: JSON.stringify({ password, code }),
    }),
  planExecutionAlgo: (body: {
    instrument_id: string;
    side: "BUY" | "SELL";
    algo_type: "TWAP" | "VWAP" | "ICEBERG";
    total_quantity: number;
    slices: number;
    duration_minutes: number;
    display_qty?: number;
    provider_id?: string;
  }) =>
    request<ExecutionAlgoPlan>("/paper/orders/algo-plan", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  executeExecutionAlgo: (body: {
    instrument_id: string;
    side: "BUY" | "SELL";
    algo_type: "TWAP" | "VWAP" | "ICEBERG";
    total_quantity: number;
    slices: number;
    duration_minutes: number;
    display_qty?: number;
    provider_id?: string;
  }) =>
    request<ExecutionAlgoResult>("/paper/orders/algo-execute", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  runMlWalkforward: (body: {
    instrument_id: string;
    provider_id?: string;
    n_folds?: number;
    embargo_bars?: number;
    l2_reg?: number;
    initial_capital?: number;
  }) =>
    request<MlWalkForwardResponse>("/research/ml-walkforward", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  authRefresh: () => request<AuthSessionPayload>("/auth/refresh", { method: "POST" }),
  authLogout: () => request<{ logged_out: boolean }>("/auth/logout", { method: "POST" }),
  authListSessions: () =>
    request<{ auth_mode: string; sessions: { id: string; user_agent: string; revoked: boolean; expires_at: string; created_at: string }[] }>(
      "/auth/sessions",
    ),
  authRevokeSession: (sessionId: string) =>
    request<{ revoked: boolean; session_id: string }>(
      `/auth/sessions/${encodeURIComponent(sessionId)}/revoke`,
      { method: "POST" },
    ),
  authRevokeAllSessions: () =>
    request<{ revoked_sessions: number }>("/auth/sessions/revoke-all", { method: "POST" }),
  authChangePassword: (payload: {
    current_password: string;
    new_password: string;
    revoke_other_sessions?: boolean;
  }) =>
    request<AuthSessionPayload & { password_changed: boolean; revoked_other_sessions: number }>(
      "/auth/change-password",
      { method: "POST", body: JSON.stringify(payload) },
    ),
  downloadPaperLedgerCsv: () => downloadTextFile("/paper/ledger/export", "quantedge-ledger.csv"),
  downloadPaperExecutionsCsv: () =>
    downloadTextFile("/paper/executions/export", "quantedge-trades.csv"),
  getPaperWorkerStatus: () => request<BackendPaperWorkerStatus>("/paper/worker/status"),
  triggerPaperWorkerCycle: (providerId = "nse_market_watch") =>
    request<{ cycle: BackendPaperWorkerCycle; worker: BackendPaperWorkerStatus }>(
      `/paper/worker/run-now?provider_id=${encodeURIComponent(providerId)}`,
      { method: "POST" },
    ),
  togglePaperWorker: (paused: boolean) =>
    request<BackendPaperWorkerStatus>("/paper/worker/toggle", {
      method: "POST",
      body: JSON.stringify({ paused }),
    }),
  getNseMarketPulse: () => request<NseMarketPulseResponse>("/market-data/nse-pulse"),
  uploadNseMarketPulse: (
    feedType: "gainers" | "losers" | "52w_high" | "52w_low" | "nifty50" | "preopen",
    csvContent: string,
  ) =>
    request<NseMarketPulseResponse & { uploaded_feed: string; uploaded_rows: number }>(
      "/market-data/nse-pulse/upload",
      {
        method: "POST",
        body: JSON.stringify({ feed_type: feedType, csv_content: csvContent }),
      },
    ),
  previewPaperOrder: (payload: {
    instrument_id: string;
    side: "BUY" | "SELL";
    order_type: string;
    quantity: number;
    limit_price?: number;
    stop_price?: number;
    provider_id?: string;
  }) =>
    request<BackendOrderPreviewResponse>("/paper/orders/preview", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  verifyAuditLogs: () => request<BackendAuditChainStatus>("/admin/audit-logs/verify"),
  getSecurityPosture: () => request<BackendSecurityPosture>("/security/posture"),
  getMarketRegime: (providerId = "quantedge_sample") =>
    request<MarketRegimeResponse>(
      `/intelligence/market-regime?provider_id=${encodeURIComponent(providerId)}`,
    ),
  getStrategyRecommendations: (
    instrumentId = "NSE:RELIANCE",
    providerId = "quantedge_sample",
  ) =>
    request<StrategyRecommendationResponse>(
      `/intelligence/recommend-strategies?instrument_id=${encodeURIComponent(instrumentId)}&provider_id=${encodeURIComponent(providerId)}`,
    ),
  getTradeSignals: (providerId = "quantedge_sample") =>
    request<TradeSignalsResponse>(
      `/intelligence/trade-signals?provider_id=${encodeURIComponent(providerId)}`,
    ),
  getStrategyHealth: (providerId = "quantedge_sample") =>
    request<StrategyHealthResponse>(
      `/intelligence/strategy-health?provider_id=${encodeURIComponent(providerId)}`,
    ),
  getQuantScreener: (params?: { preset?: string; search?: string; limit?: number }) => {
    const qs = new URLSearchParams();
    if (params?.preset) qs.set("preset", params.preset);
    if (params?.search) qs.set("search", params.search);
    if (params?.limit) qs.set("limit", String(params.limit));
    return request<QuantScreenerResponse>(
      `/intelligence/screener${qs.toString() ? `?${qs.toString()}` : ""}`,
    );
  },
  askQuantAssistant: (question: string) =>
    request<QuantAssistantResponse>("/intelligence/ask", {
      method: "POST",
      body: JSON.stringify({ question }),
    }),
  optimizePortfolio: (body: {
    symbols?: string[];
    method: "equal_weight" | "risk_parity" | "min_variance" | "max_sharpe";
    capital_inr?: number;
    max_weight?: number;
    target_volatility?: number;
    provider_id?: string;
  }) =>
    request<PortfolioOptimizeResponse>("/portfolio/optimize", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  getComplianceReadiness: () => request<ComplianceReadinessResponse>("/compliance/readiness"),
  /* Flagship Suite Seeder, Multi-Strategy Comparison, Stress Testing & Scoped API Keys */
  seedFullDemoSuite: () =>
    request<DemoSuiteSeedResponse>("/workspace/seed-demo-suite", { method: "POST" }),
  compareBacktests: (body: {
    instrument_id: string;
    provider_id?: string;
    timeframe?: string;
    start_date?: string;
    end_date?: string;
    initial_capital?: number;
    slippage_bps?: number;
    strategy_keys?: string[];
  }) =>
    request<BacktestCompareResponse>("/backtests/compare", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  runPortfolioStressTest: (body: {
    scenario: string;
    market_shock_pct?: number;
    sector_shocks?: Record<string, number>;
  }) =>
    request<PortfolioStressResponse>("/portfolio/stress-test", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  listApiKeys: () => request<{ api_keys: ScopedApiKey[] }>("/auth/api-keys"),
  createApiKey: (body: { name: string; scopes: string[]; expires_in_days?: number }) =>
    request<{ api_key: ScopedApiKey; secret: string; warning: string }>("/auth/api-keys", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  revokeApiKey: (keyId: string) =>
    request<{ id: string; revoked: boolean }>(`/auth/api-keys/${encodeURIComponent(keyId)}`, {
      method: "DELETE",
    }),
};

export interface DemoSuiteSeedResponse {
  workspace_id: string;
  paper_orders_seeded: number;
  journal_entries_seeded: number;
  backtests_seeded: number;
  account: PaperAccountSnapshot;
}

export interface BacktestCompareRow {
  rank: number;
  strategy_key: string;
  strategy_name: string;
  total_return_pct: number;
  cagr_pct: number;
  sharpe_ratio: number;
  sortino_ratio: number;
  max_drawdown_pct: number;
  win_rate_pct: number;
  profit_factor: number;
  total_trades: number;
  total_costs: number;
  final_equity: number;
}

export interface BacktestCompareResponse {
  instrument_id: string;
  provider_id: string;
  data_source_type: string;
  start_date: string;
  end_date: string;
  bar_count: number;
  initial_capital: number;
  leaderboard: BacktestCompareRow[];
  equity_series: Record<string, string | number>[];
  winner: BacktestCompareRow & { summary: string };
}

export interface PortfolioStressHolding {
  symbol: string;
  instrument_id: string;
  sector: string;
  beta: number;
  quantity: number;
  current_price: number;
  shocked_price: number;
  effective_shock_pct: number;
  current_value: number;
  shocked_value: number;
  pnl_impact: number;
}

export interface PortfolioStressMatrixRow {
  scenario: string;
  label: string;
  market_shock_pct: number;
  projected_equity: number;
  total_pnl_impact: number;
  portfolio_impact_pct: number;
  status: "PASS" | "BREACH";
}

export interface PortfolioStressResponse {
  scenario: string;
  label: string;
  market_shock_pct: number;
  current_equity: number;
  projected_equity: number;
  total_pnl_impact: number;
  portfolio_impact_pct: number;
  implied_drawdown_pct: number;
  status: "PASS" | "BREACH";
  risk_breaches: string[];
  holdings: PortfolioStressHolding[];
  risk_limits: { max_daily_loss_pct: number; max_drawdown_pct: number };
  cash_buffer: number;
  cash_buffer_pct: number;
  preset_matrix: PortfolioStressMatrixRow[];
  note: string;
}

export interface ScopedApiKey {
  id: string;
  workspace_id: string;
  user_id: string;
  name: string;
  key_prefix: string;
  scopes: string[];
  last_used_at: string | null;
  expires_at: string | null;
  revoked: boolean;
  created_at: string | null;
}

export interface MarketRegimeResponse {
  regime: string;
  label: string;
  confidence: number;
  summary: string;
  metrics: {
    vol_20d_pct: number;
    vol_60d_pct: number;
    ema_spread_pct: number;
    return_20d_pct: number;
    breadth_hl_ratio: number;
    nifty50_advances: number;
    nifty50_declines: number;
    nifty50_ltp: number;
    nifty50_change_pct: number;
  };
  recommended_families: string[];
  data_sources: string[];
}

export interface StrategyHealthItem {
  id: string;
  name: string;
  category: string;
  lifecycle_status: string;
  health_score: number | null;
  health_status: "HEALTHY" | "WATCH" | "DEGRADED" | "UNTESTED";
  regime_fit: "HIGH" | "MEDIUM" | "LOW";
  sharpe_ratio: number | null;
  max_drawdown: number | null;
  total_return: number | null;
  alerts: string[];
  recommendation: string;
}

export interface StrategyRecommendationItem {
  rank: number;
  strategy_id: string;
  strategy_key: string;
  strategy_name: string;
  family: string;
  fit_score: number;
  fit_label: "BEST FIT" | "STRONG FIT" | "MODERATE" | "CAUTION";
  why_this_strategy: string;
  when_it_works: string;
  when_it_fails: string;
  suggested_risk_controls: {
    stop_loss_pct: number;
    max_position_pct: number;
    ideal_timeframe: string;
  };
}

export interface StrategyRecommendationResponse {
  instrument_id: string;
  provider_id: string;
  data_source_type: string;
  regime: {
    code: string;
    label: string;
    confidence: number;
    summary: string;
  };
  diagnostics: {
    vol_20d_pct: number;
    ema_spread_pct: number;
    rsi_14: number;
    range_position_pct: number;
    autocorr_1d: number;
    behavior_label: string;
  };
  top_pick: StrategyRecommendationItem;
  recommendations: StrategyRecommendationItem[];
  disclaimer: string;
}

export interface TradeSignalItem {
  instrument_id: string;
  symbol: string;
  action: "BUY" | "HOLD" | "SELL";
  confidence: number;
  score: number;
  last_price: number;
  stop_loss_price: number;
  target_price: number;
  risk_reward: number;
  vol_20d_pct: number;
  ema_spread_pct: number;
  rsi_14: number;
  range_pos_pct: number;
  holding: {
    quantity: number;
    avg_entry: number;
    unrealized_pnl_pct: number;
    weight_pct: number;
  } | null;
  reasons: string[];
  strategy_id: string;
  strategy_name: string;
  price_source: string;
  signal_provider: string;
}

export interface TradeSignalsResponse {
  workspace_id: string;
  summary: {
    total: number;
    buy: number;
    hold: number;
    sell: number;
    held: number;
  };
  signals: TradeSignalItem[];
  disclaimer: string;
}

export interface StrategyHealthResponse {
  regime: string;
  regime_label: string;
  summary: { total: number; healthy: number; watch: number; degraded: number; untested: number };
  strategies: StrategyHealthItem[];
}

export interface QuantScreenerRow {
  symbol: string;
  instrument_id: string;
  ltp: number;
  change_pct: number;
  volume: number;
  value_cr: number;
  week52_high: number;
  week52_low: number;
  dist_from_52w_high_pct: number;
  dist_from_52w_low_pct: number;
  intraday_range_pct: number;
  chng_30d_pct: number;
  chng_365d_pct: number;
  preopen_gap_pct: number;
  preopen_imbalance_qty: number;
  ffm_cap_cr: number;
  momentum_score: number;
  anomaly_tags: string[];
  data_classification: string;
}

export interface QuantScreenerResponse {
  as_of: string;
  data_classification: string;
  preset: string;
  total_universe: number;
  matched_count: number;
  counts: {
    all: number;
    near_52w_high: number;
    near_52w_low: number;
    momentum_leaders: number;
    high_turnover: number;
    unusual_activity: number;
  };
  stocks: QuantScreenerRow[];
}

export interface QuantAssistantResponse {
  question: string;
  intent: string;
  answer: string;
  highlights: { label: string; value: string; tone: "positive" | "negative" | "warning" | "info" | "neutral" }[];
  citations: { source: string; classification: string }[];
  suggested_followups: string[];
  disclaimer: string;
}

export interface PortfolioOptimizeResponse {
  method: string;
  capital_inr: number;
  invested_capital_inr: number;
  cash_reserve_inr: number;
  cash_reserve_pct: number;
  expected_annual_return: number;
  expected_annual_volatility: number;
  expected_sharpe: number;
  diversification_ratio: number;
  target_volatility: number;
  max_weight: number;
  allocations: {
    instrument_id: string;
    symbol: string;
    weight_pct: number;
    target_inr: number;
    reference_price: number;
    price_source: string;
    estimated_shares: number;
    annualized_vol: number;
  }[];
  disclaimer: string;
}

export interface ComplianceReadinessResponse {
  app_version: string;
  workspace_id: string;
  active_systems_count: number;
  systems: { id: number; name: string; status: string; detail: string }[];
  sebi_controls: { id: string; control: string; status: string; note: string }[];
  audit_chain_intact: boolean;
  disclaimer: string;
}

export interface NsePulse52WItem {
  symbol: string;
  series: string;
  ltp: number;
  change_pct: number;
  new_52w_price: number;
  prev_extreme_price: number;
  prev_extreme_date: string;
  exchange: string;
  data_classification: string;
}

export interface NsePulseMoverItem {
  symbol: string;
  open: number;
  high: number;
  low: number;
  prev_close: number;
  ltp: number;
  change_pct: number;
  volume: number;
  value_inr: number;
  value_cr: number;
  corporate_action_date: string;
  exchange: string;
  data_classification: string;
}

export interface NsePulseNifty50Item {
  symbol: string;
  is_index: boolean;
  open: number;
  high: number;
  low: number;
  prev_close: number;
  ltp: number;
  indicative_vwap: number | null;
  change: number;
  change_pct: number;
  volume: number;
  value_inr: number;
  value_cr: number;
  week52_high: number;
  week52_low: number;
  chng_30d_pct: number;
  chng_365d_pct: number;
  exchange: string;
  data_classification: string;
}

export interface NsePulsePreOpenItem {
  symbol: string;
  prev_close: number;
  best_bid_qty: number;
  best_bid_price: number;
  best_ask_price: number;
  best_ask_qty: number;
  bid_ask_spread: number;
  change: number;
  change_pct: number;
  final_price: number;
  final_volume: number;
  value_inr: number;
  value_cr: number;
  ffm_cap_inr: number;
  ffm_cap_cr: number;
  imbalance_qty: number;
  week52_high: number;
  week52_low: number;
  exchange: string;
  data_classification: string;
}

export interface NseMarketPulseResponse {
  as_of: string;
  exchange: string;
  data_classification: string;
  source: string;
  summary: {
    high_52w_count: number;
    low_52w_count: number;
    high_low_ratio: number;
    high_share_pct: number;
    top_gainer: NsePulseMoverItem | null;
    top_loser: NsePulseMoverItem | null;
    gainers_turnover_cr: number;
    losers_turnover_cr: number;
    nifty50_index?: NsePulseNifty50Item | null;
    nifty50_count?: number;
    nifty50_advances?: number;
    nifty50_declines?: number;
    nifty50_unchanged?: number;
    nifty50_total_turnover_cr?: number;
    preopen_count?: number;
    preopen_total_value_cr?: number;
    preopen_top_gap_up?: NsePulsePreOpenItem | null;
    preopen_top_gap_down?: NsePulsePreOpenItem | null;
  };
  top_gainers: NsePulseMoverItem[];
  top_losers: NsePulseMoverItem[];
  week52_highs: NsePulse52WItem[];
  week52_lows: NsePulse52WItem[];
  nifty50_index?: NsePulseNifty50Item | null;
  nifty50_constituents?: NsePulseNifty50Item[];
  preopen_market?: NsePulsePreOpenItem[];
}

export interface ExecutionAlgoPlan {
  algo_id: string;
  instrument_id: string;
  side: "BUY" | "SELL";
  algo_type: "TWAP" | "VWAP" | "ICEBERG";
  total_quantity: number;
  slices_count: number;
  duration_minutes: number;
  reference_price: number;
  total_notional_inr: number;
  naive_slippage_bps: number;
  sliced_slippage_bps: number;
  estimated_savings_bps: number;
  estimated_savings_inr: number;
  data_source_type?: string;
  schedule: {
    slice_no: number;
    offset_minutes: number;
    quantity: number;
    weight_pct: number;
    notional_inr: number;
  }[];
}

export interface ExecutionAlgoResult {
  plan: ExecutionAlgoPlan;
  executed_slices: number;
  rejected_slices: number;
  total_filled_quantity: number;
  avg_execution_price: number | null;
  child_orders: {
    slice_no: number;
    order_id: string;
    quantity: number;
    filled_quantity: number;
    avg_fill_price: number | null;
    status: string;
    rejection_reason: string | null;
  }[];
}

export interface MlWalkForwardResponse {
  instrument_id: string;
  provider_id: string;
  model: string;
  n_folds: number;
  embargo_bars: number;
  metrics: {
    oos_accuracy: number;
    oos_precision: number;
    oos_recall: number;
    information_coefficient: number;
    oos_strategy_return: number;
    oos_benchmark_return: number;
    oos_sharpe: number;
    oos_bars: number;
  };
  feature_importance: { feature: string; importance: number }[];
  folds: {
    fold: number;
    train_bars: number;
    embargo_bars: number;
    test_start: string;
    test_end: string;
    accuracy: number;
    ic: number;
    strategy_return: number;
    benchmark_return: number;
  }[];
  equity_curve: { date: string; equity: number; benchmark: number }[];
  disclaimer: string;
}

export interface AuthSessionPayload {
  access_token: string;
  token_type: string;
  expires_in: number;
  auth_mode: "jwt" | "demo_header";
  workspace_id: string;
  role_id: string;
  permissions: string[];
  user: {
    id: string;
    email: string;
    display_name: string;
    persona: string;
    default_mode: "visual" | "hybrid" | "developer";
    is_super_admin: boolean;
    is_suspended: boolean;
  };
  workspaces: { id: string; name: string; kind: string; default_account_id: string | null }[];
}

export interface BackendOrderbookResponse {
  instrument_id: string;
  provider: string;
  depth_source_type: string;
  ltp: number;
  lot_size: number;
  tick_size: number;
  orderbook: {
    symbol: string;
    best_bid: number | null;
    best_ask: number | null;
    spread_bps: number | null;
    bids: { price: number; quantity: number; orders: number }[];
    asks: { price: number; quantity: number; orders: number }[];
  };
  impact_preview: {
    side: "BUY" | "SELL";
    requested_qty: number;
    filled_qty: number;
    unfilled_qty: number;
    reference_price: number | null;
    vwap: number | null;
    slippage_bps: number | null;
    fills: { resting_order_id: string; price: number; quantity: number }[];
  };
  note: string;
}

export interface BackendRangeAnalyticsResponse {
  instrument_id: string;
  provider: string;
  timeframe: string;
  total_bars_indexed: number;
  start_date: string;
  end_date: string;
  window_open_close: {
    start_close: number;
    end_close: number;
    return_pct: number;
  };
  left: number;
  right: number;
  bars: number;
  range_high: number;
  range_low: number;
  max_drawdown: number;
  max_drawdown_pct: number;
}
