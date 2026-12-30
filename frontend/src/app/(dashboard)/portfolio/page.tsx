"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, Briefcase, Coins, Download, PiggyBank, RefreshCw, Sliders, Sparkles, TrendingUp, Wallet } from "lucide-react";
import { toast } from "sonner";

import { AllocationChart } from "@/components/charts/allocation-chart";
import { TradeSignalsPanel } from "@/components/intelligence/trade-signals-panel";
import { PageHeader } from "@/components/layout/page-header";
import { StressTestPanel } from "@/components/portfolio/stress-test-panel";
import { useQuantEdge } from "@/components/providers/quantedge-store";
import { MetricCard } from "@/components/shared/metric-card";
import { EmptyState, LoadingState } from "@/components/shared/states";
import { StatusBadge } from "@/components/shared/status-badge";
import { PositionsTable } from "@/components/tables/positions-table";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import {
  quantEdgeApi,
  type BackendPosition,
  type BackendRiskAnalytics,
  type PaperAccountSnapshot,
  type PortfolioOptimizeResponse,
} from "@/lib/api-client";
import { formatMoney, formatPercent } from "@/lib/format";
import type { AllocationSlice, Position } from "@/types";

function mapToTablePosition(p: BackendPosition, totalEquity: number): Position {
  return {
    id: String(p.id),
    symbol: p.instrument_id,
    displaySymbol: p.symbol,
    name: `${p.exchange} Cash Equity`,
    assetClass: "IN_EQUITY",
    sector: p.exchange,
    currency: "INR",
    quantity: p.quantity,
    avgEntry: p.avg_entry_price,
    currentPrice: p.last_price,
    marketValueLocal: p.market_value,
    marketValue: p.market_value,
    costBasis: p.cost_basis,
    unrealizedPnl: p.unrealized_pnl,
    unrealizedPnlPct: p.return_pct,
    dayPnl: 0,
    weight: totalEquity > 0 ? p.market_value / totalEquity : 0,
    strategyId: p.strategy_id ?? "manual",
    strategyName: p.strategy_id ?? "Manual Paper Order",
    openedAt: new Date().toISOString(),
  };
}

export default function PortfolioOverviewPage() {
  const { activeWorkspace, activeUserId } = useQuantEdge();
  const [account, setAccount] = React.useState<PaperAccountSnapshot | null>(null);
  const [positions, setPositions] = React.useState<BackendPosition[]>([]);
  const [risk, setRisk] = React.useState<BackendRiskAnalytics | null>(null);
  const [offline, setOffline] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [seeding, setSeeding] = React.useState(false);
  const [stressRefresh, setStressRefresh] = React.useState(0);

  // Portfolio Allocation Optimizer state
  const [optMethod, setOptMethod] = React.useState<
    "equal_weight" | "risk_parity" | "min_variance" | "max_sharpe"
  >("risk_parity");
  const [optTargetVolPct, setOptTargetVolPct] = React.useState("14");
  const [optMaxWeightPct, setOptMaxWeightPct] = React.useState("25");
  const [optBusy, setOptBusy] = React.useState(false);
  const [optResult, setOptResult] = React.useState<PortfolioOptimizeResponse | null>(null);

  const handleRunOptimizer = async (methodOverride?: "equal_weight" | "risk_parity" | "min_variance" | "max_sharpe") => {
    const useMethod = methodOverride ?? optMethod;
    setOptBusy(true);
    try {
      const res = await quantEdgeApi.optimizePortfolio({
        method: useMethod,
        capital_inr: account?.total_equity ?? 1_000_000,
        target_volatility: Math.max(0.03, Math.min(0.6, (Number(optTargetVolPct) || 14) / 100)),
        max_weight: Math.max(0.15, Math.min(1.0, (Number(optMaxWeightPct) || 25) / 100)),
      });
      setOptResult(res);
      toast.success(`Computed ${useMethod.replaceAll("_", " ")} allocation`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Portfolio optimization failed");
    } finally {
      setOptBusy(false);
    }
  };

  const loadData = React.useCallback(async () => {
    try {
      const [acct, posRes, riskRes] = await Promise.all([
        quantEdgeApi.getPaperAccount(),
        quantEdgeApi.getPaperPositions(),
        quantEdgeApi.getRiskAnalytics(),
      ]);
      setAccount(acct);
      setPositions(posRes.positions);
      setRisk(riskRes);
      setOffline(false);
      setStressRefresh((n) => n + 1);
    } catch {
      setOffline(true);
    } finally {
      setLoading(false);
    }
  }, []);

  const handleSeedDemoSuite = React.useCallback(async () => {
    setSeeding(true);
    try {
      const res = await quantEdgeApi.seedFullDemoSuite();
      toast.success(
        `Demo suite ready (${res.paper_orders_seeded} orders, ${res.journal_entries_seeded} journal, ${res.backtests_seeded} backtests)`,
      );
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load full demo suite");
    } finally {
      setSeeding(false);
    }
  }, [loadData]);

  React.useEffect(() => {
    let active = true;
    Promise.all([
      quantEdgeApi.getPaperAccount(),
      quantEdgeApi.getPaperPositions(),
      quantEdgeApi.getRiskAnalytics(),
    ])
      .then(([acct, posRes, riskRes]) => {
        if (!active) return;
        setAccount(acct);
        setPositions(posRes.positions);
        setRisk(riskRes);
        setOffline(false);
        setLoading(false);
      })
      .catch(() => {
        if (active) {
          setOffline(true);
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [activeWorkspace.id, activeUserId]);

  const totalEquity = account?.total_equity ?? 1_000_000;
  const tablePositions = React.useMemo(
    () => positions.map((p) => mapToTablePosition(p, totalEquity)),
    [positions, totalEquity],
  );

  const allocationSlices: AllocationSlice[] = React.useMemo(() => {
    const cash = account?.available_cash ?? 1_000_000;
    const eq = account?.market_value ?? 0;
    const slices: AllocationSlice[] = [
      {
        key: "cash",
        label: "Available Cash (INR)",
        value: cash,
        weight: totalEquity > 0 ? cash / totalEquity : 1,
        color: "#54D6C4",
      },
    ];
    if (eq > 0) {
      slices.push({
        key: "equities",
        label: "NSE/BSE Cash Equities",
        value: eq,
        weight: totalEquity > 0 ? eq / totalEquity : 0,
        color: "#7194FF",
      });
    }
    if ((account?.reserved_capital ?? 0) > 0) {
      slices.push({
        key: "reserved",
        label: "Reserved Capital",
        value: account?.reserved_capital ?? 0,
        weight: totalEquity > 0 ? (account?.reserved_capital ?? 0) / totalEquity : 0,
        color: "#E8B45B",
      });
    }
    return slices;
  }, [account, totalEquity]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Portfolio Overview"
        description={`Workspace-isolated ₹10,00,000 simulated paper portfolio (${account?.account_id ?? activeWorkspace.name}) backed by the FastAPI accounting ledger.`}
        badge={
          <StatusBadge
            label={offline ? "Backend Offline" : `${account?.account_id ?? "SIMULATED"} · Reconciled`}
            tone={offline ? "warning" : account?.reconciliation.reconciled ? "positive" : "warning"}
            dot
          />
        }
        actions={
          <>
            <Button
              size="sm"
              disabled={seeding || offline}
              onClick={() => void handleSeedDemoSuite()}
            >
              <Sparkles className="size-3.5" />
              {seeding ? "Seeding..." : "Load Full Demo Suite"}
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={offline}
              onClick={() => {
                quantEdgeApi
                  .downloadPaperLedgerCsv()
                  .then((fn) => toast.success(`Downloaded ${fn}`))
                  .catch((err) => toast.error(err instanceof Error ? err.message : "Export failed"));
              }}
            >
              <Download className="size-3.5" />
              Ledger CSV
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={offline}
              onClick={() => {
                quantEdgeApi
                  .downloadPaperExecutionsCsv()
                  .then((fn) => toast.success(`Downloaded ${fn}`))
                  .catch((err) => toast.error(err instanceof Error ? err.message : "Export failed"));
              }}
            >
              <Download className="size-3.5" />
              Trades CSV
            </Button>
            <Button variant="outline" size="sm" onClick={() => void loadData()}>
              <RefreshCw className="size-3.5" />
              Refresh
            </Button>
          </>
        }
      />

      {/* 5 Live Workspace Portfolio KPIs */}
      {loading ? (
        <LoadingState rows={3} />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <MetricCard
          label="Portfolio Equity"
          value={formatMoney(totalEquity, { decimals: 2 })}
          delta={account ? formatPercent(account.total_return_pct) : "₹10L initial"}
          deltaTone={(account?.total_return_pct ?? 0) >= 0 ? "positive" : "negative"}
          icon={Briefcase}
        />
        <MetricCard
          label="Invested Capital"
          value={formatMoney(account?.invested_capital ?? 0, { decimals: 2 })}
          sublabel={`${positions.length} open holdings`}
          icon={Coins}
        />
        <MetricCard
          label="Available Cash"
          value={formatMoney(account?.available_cash ?? 1_000_000, { decimals: 2 })}
          sublabel={formatPercent(
            totalEquity > 0 ? (account?.available_cash ?? 1_000_000) / totalEquity : 1,
            { signed: false, decimals: 1 },
          )}
          icon={Wallet}
        />
        <MetricCard
          label="Realized P&L"
          value={formatMoney(account?.realized_pnl ?? 0, { decimals: 2, signed: true })}
          sublabel={`Costs: ${formatMoney(account?.total_trading_costs ?? 0)}`}
          deltaTone={(account?.realized_pnl ?? 0) >= 0 ? "positive" : "negative"}
          icon={PiggyBank}
        />
        <MetricCard
          label="Unrealized P&L"
          value={formatMoney(account?.unrealized_pnl ?? 0, { decimals: 2, signed: true })}
          delta={
            (account?.invested_capital ?? 0) > 0
              ? formatPercent((account?.unrealized_pnl ?? 0) / (account?.invested_capital ?? 1))
              : "0.00%"
          }
          deltaTone={(account?.unrealized_pnl ?? 0) >= 0 ? "positive" : "negative"}
          icon={TrendingUp}
        />
      </div>
      )}

      {/* Allocation + Concentration */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="border-border bg-card lg:col-span-5">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Capital Allocation</CardTitle>
            <CardDescription className="text-xs">
              Live split between deployed cash equities and available INR cash
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-2">
            <AllocationChart slices={allocationSlices} currency="INR" />
          </CardContent>
        </Card>

        <Card className="border-border bg-card lg:col-span-7">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Portfolio Concentration &amp; Limits</CardTitle>
            <CardDescription className="text-xs">
              Computed from live workspace positions and risk configuration
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-md border border-border/60 bg-surface-2/50 p-2.5">
                <div className="text-[10px] text-subtle uppercase">Exposure</div>
                <div className="mt-1 text-base font-semibold text-foreground num">
                  {formatPercent(account?.exposure_pct ?? 0, { signed: false, decimals: 1 })}
                </div>
                <div className="text-[10px] text-subtle">
                  Limit {formatPercent(account?.risk_limits.max_portfolio_exposure_pct ?? 0.7, { signed: false, decimals: 0 })}
                </div>
              </div>
              <div className="rounded-md border border-border/60 bg-surface-2/50 p-2.5">
                <div className="text-[10px] text-subtle uppercase">Top 3 Weight</div>
                <div className="mt-1 text-base font-semibold text-foreground num">
                  {formatPercent(risk?.top3_weight_pct ?? 0, { signed: false, decimals: 1 })}
                </div>
                <div className="text-[10px] text-subtle">{positions.length} positions</div>
              </div>
              <div
                className="rounded-md border border-border/60 bg-surface-2/50 p-2.5"
                title="Herfindahl-Hirschman Index measures concentration: 0 = widely diversified across many stocks, 1 = all capital in a single stock."
              >
                <div className="text-[10px] text-subtle uppercase">HHI Index</div>
                <div className="mt-1 text-base font-semibold text-foreground num">
                  {(risk?.concentration_hhi ?? 0).toFixed(3)}
                </div>
                <div className="text-[10px] text-subtle">0 = diversified · 1 = single stock</div>
              </div>
            </div>

            {positions.length === 0 ? (
              <div className="rounded-md border border-border/60 bg-surface-2/40 p-3 text-muted-foreground">
                No open holdings in <strong>{activeWorkspace.name}</strong> yet. Seed sample trades or route a paper order in Execution Center to inspect live exposure.
              </div>
            ) : (
              <div className="space-y-2.5">
                {(risk?.positions_concentration ?? []).slice(0, 6).map((item) => (
                  <div key={item.symbol} className="space-y-1">
                    <div className="flex items-center justify-between">
                      <Link
                        href={`/markets?symbol=${encodeURIComponent(item.symbol)}`}
                        className="font-medium text-foreground transition-colors hover:text-primary hover:underline"
                      >
                        {item.symbol}
                      </Link>
                      <span className="font-semibold text-primary num">
                        {formatPercent(item.weight_pct, { signed: false, decimals: 1 })}
                      </span>
                    </div>
                    <Progress value={Math.min(100, item.weight_pct * 100)} className="h-1.5 bg-surface-2" />
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Holdings breakdown */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-foreground">Holdings Breakdown</h2>
          <Link
            href="/execution"
            className="inline-flex items-center gap-0.5 text-xs font-medium text-primary hover:underline"
          >
            Route Paper Order / Execution Center
            <ArrowUpRight className="size-3.5" />
          </Link>
        </div>

        {loading ? (
          <LoadingState rows={4} />
        ) : tablePositions.length === 0 ? (
          <EmptyState
            title="No open paper positions"
            description="Load the full QuantEdge demo suite (4 NSE holdings, journal reviews & 3 backtest experiments) or place an order in Execution Center."
            action={
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Button
                  size="sm"
                  disabled={seeding || offline}
                  onClick={() => void handleSeedDemoSuite()}
                >
                  <Sparkles className="size-3.5" />
                  {seeding ? "Seeding..." : "Load Full Demo Suite"}
                </Button>
                <Button variant="outline" size="sm" asChild>
                  <Link href="/execution">Open Execution Center</Link>
                </Button>
              </div>
            }
          />
        ) : (
          <PositionsTable positions={tablePositions} />
        )}
      </div>

      {/* Quantitative Trade Signals (BUY / HOLD / SELL) */}
      <div id="trade-signals">
        <TradeSignalsPanel />
      </div>

      {/* Portfolio What-If Stress Test & Shock Simulator */}
      <StressTestPanel refreshToken={stressRefresh} offline={offline} />

      {/* Institutional Portfolio Allocation Optimizer */}
      <Card className="border-border bg-card">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <Sliders className="size-4 text-primary" />
                Institutional Portfolio Allocation Optimizer
              </CardTitle>
              <CardDescription className="text-xs">
                Covariance-based long-only allocation with conservative volatility targeting (never levered above 100%)
              </CardDescription>
            </div>
            <StatusBadge label="v2.0 Capital Allocator" tone="info" dot />
          </div>
        </CardHeader>
        <CardContent className="space-y-4 text-xs">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <div className="space-y-1">
              <div className="eyebrow">Optimization Method</div>
              <div
                role="group"
                aria-label="Portfolio optimization method"
                className="inline-flex min-h-9 flex-wrap items-center gap-1 rounded-lg bg-surface-2 p-1"
              >
                {(
                  [
                    { id: "risk_parity", label: "Risk Parity" },
                    { id: "min_variance", label: "Min Variance" },
                    { id: "max_sharpe", label: "Max Sharpe" },
                    { id: "equal_weight", label: "Equal Weight" },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={optMethod === m.id}
                    onClick={() => setOptMethod(m.id)}
                    className={`inline-flex h-7 shrink-0 items-center rounded-md px-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
                      optMethod === m.id
                        ? "bg-surface text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-end gap-2.5">
              <div className="w-28 space-y-1">
                <Label htmlFor="opt-target-vol" className="text-[11px] text-muted-foreground">
                  Target Vol (%)
                </Label>
                <Input
                  id="opt-target-vol"
                  type="number"
                  min={4}
                  max={50}
                  step={1}
                  value={optTargetVolPct}
                  onChange={(e) => setOptTargetVolPct(e.target.value)}
                  className="h-8 bg-surface-2 text-xs num"
                />
              </div>
              <div className="w-28 space-y-1">
                <Label htmlFor="opt-max-weight" className="text-[11px] text-muted-foreground">
                  Max Weight (%)
                </Label>
                <Input
                  id="opt-max-weight"
                  type="number"
                  min={15}
                  max={100}
                  step={5}
                  value={optMaxWeightPct}
                  onChange={(e) => setOptMaxWeightPct(e.target.value)}
                  className="h-8 bg-surface-2 text-xs num"
                />
              </div>
              <Button
                type="button"
                size="sm"
                disabled={optBusy || offline}
                onClick={() => void handleRunOptimizer()}
              >
                {optBusy ? "Optimizing..." : "Optimize ₹10L Allocation"}
              </Button>
            </div>
          </div>

          {optResult && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5 num">
                <div className="rounded border border-border/60 bg-surface-2/40 p-2.5">
                  <div className="text-[10px] text-subtle uppercase">Exp. Return</div>
                  <div className="mt-0.5 font-semibold text-positive">
                    {formatPercent(optResult.expected_annual_return)}
                  </div>
                </div>
                <div className="rounded border border-border/60 bg-surface-2/40 p-2.5">
                  <div className="text-[10px] text-subtle uppercase">Exp. Volatility</div>
                  <div className="mt-0.5 font-semibold text-foreground">
                    {formatPercent(optResult.expected_annual_volatility, { signed: false })}
                  </div>
                </div>
                <div className="rounded border border-border/60 bg-surface-2/40 p-2.5">
                  <div className="text-[10px] text-subtle uppercase">Exp. Sharpe</div>
                  <div className="mt-0.5 font-semibold text-foreground">
                    {optResult.expected_sharpe.toFixed(2)}
                  </div>
                </div>
                <div className="rounded border border-border/60 bg-surface-2/40 p-2.5">
                  <div className="text-[10px] text-subtle uppercase">Diversification</div>
                  <div className="mt-0.5 font-semibold text-primary">
                    {optResult.diversification_ratio.toFixed(2)}×
                  </div>
                </div>
                <div className="rounded border border-border/60 bg-surface-2/40 p-2.5">
                  <div className="text-[10px] text-subtle uppercase">Cash Reserve</div>
                  <div className="mt-0.5 font-semibold text-foreground">
                    {formatMoney(optResult.cash_reserve_inr, { decimals: 0 })} ({optResult.cash_reserve_pct.toFixed(1)}%)
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-left text-xs">
                  <thead className="bg-surface-2 text-[10px] font-semibold text-subtle uppercase">
                    <tr>
                      <th className="px-3 py-2">Instrument</th>
                      <th className="px-3 py-2 text-right">Target Weight</th>
                      <th className="px-3 py-2 text-right">Target INR</th>
                      <th className="px-3 py-2 text-right">Ref Price</th>
                      <th className="px-3 py-2 text-right">Est. Shares</th>
                      <th className="px-3 py-2 text-right">Ann. Vol</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50 num">
                    {optResult.allocations.map((a) => (
                      <tr key={a.instrument_id} className="hover:bg-surface-2/40">
                        <td className="px-3 py-2 font-semibold text-foreground">
                          {a.symbol}{" "}
                          <span className="ml-1 rounded bg-surface-2 px-1 py-0.5 text-[9px] font-medium text-subtle">
                            {a.price_source === "CSV_IMPORTED" ? "NSE CSV" : "SIM"}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right font-semibold text-primary">
                          {a.weight_pct.toFixed(2)}%
                        </td>
                        <td className="px-3 py-2 text-right text-foreground">
                          {formatMoney(a.target_inr, { decimals: 0 })}
                        </td>
                        <td className="px-3 py-2 text-right text-muted-foreground">
                          ₹{a.reference_price.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                        <td className="px-3 py-2 text-right font-medium text-foreground">
                          {a.estimated_shares}
                        </td>
                        <td className="px-3 py-2 text-right text-muted-foreground">
                          {a.annualized_vol.toFixed(1)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-[11px] text-subtle">{optResult.disclaimer}</p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
