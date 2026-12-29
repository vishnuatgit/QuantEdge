"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, Briefcase, Coins, Download, PiggyBank, RefreshCw, TrendingUp, Wallet } from "lucide-react";
import { toast } from "sonner";

import { AllocationChart } from "@/components/charts/allocation-chart";
import { PageHeader } from "@/components/layout/page-header";
import { useQuantEdge } from "@/components/providers/quantedge-store";
import { MetricCard } from "@/components/shared/metric-card";
import { EmptyState } from "@/components/shared/states";
import { StatusBadge } from "@/components/shared/status-badge";
import { PositionsTable } from "@/components/tables/positions-table";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import {
  quantEdgeApi,
  type BackendPosition,
  type BackendRiskAnalytics,
  type PaperAccountSnapshot,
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
    } catch {
      setOffline(true);
    }
  }, []);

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
      })
      .catch(() => {
        if (active) setOffline(true);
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
              <div className="rounded-md border border-border/60 bg-surface-2/50 p-2.5">
                <div className="text-[10px] text-subtle uppercase">HHI Index</div>
                <div className="mt-1 text-base font-semibold text-foreground num">
                  {(risk?.concentration_hhi ?? 0).toFixed(3)}
                </div>
                <div className="text-[10px] text-subtle">0 = flat / dispersed</div>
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
                      <span className="font-medium text-foreground">{item.symbol}</span>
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

        {tablePositions.length === 0 ? (
          <EmptyState
            title="No open paper positions"
            description="Place a simulated NSE/BSE order or click Load Sample Trades in Execution Center."
            action={
              <Button size="sm" asChild>
                <Link href="/execution">Open Execution Center</Link>
              </Button>
            }
          />
        ) : (
          <PositionsTable positions={tablePositions} />
        )}
      </div>
    </div>
  );
}
