"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, RefreshCw } from "lucide-react";

import { EquityCurveChart } from "@/components/charts/equity-curve-chart";
import { PerformanceChart } from "@/components/charts/performance-chart";
import { PageHeader } from "@/components/layout/page-header";
import { useQuantEdge } from "@/components/providers/quantedge-store";
import { MetricCard } from "@/components/shared/metric-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { quantEdgeApi, type BackendExperimentSummary, type PaperAccountSnapshot } from "@/lib/api-client";
import { formatMoney, formatPercent, formatRatio } from "@/lib/format";

export default function PerformancePage() {
  const { activeWorkspace, activeUserId } = useQuantEdge();
  const [account, setAccount] = React.useState<PaperAccountSnapshot | null>(null);
  const [ensemble, setEnsemble] = React.useState<Awaited<ReturnType<typeof quantEdgeApi.runEnsemble>> | null>(null);
  const [experiments, setExperiments] = React.useState<BackendExperimentSummary[]>([]);
  const [offline, setOffline] = React.useState(false);

  const loadAll = React.useCallback(async () => {
    try {
      const [acct, ens, exps] = await Promise.all([
        quantEdgeApi.getPaperAccount(),
        quantEdgeApi.runEnsemble({ initial_capital: 1_000_000, start_date: "2026-06-28", end_date: "2026-12-28" }),
        quantEdgeApi.listExperiments(),
      ]);
      setAccount(acct);
      setEnsemble(ens);
      setExperiments(exps.experiments);
      setOffline(false);
    } catch {
      setOffline(true);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    Promise.all([
      quantEdgeApi.getPaperAccount(),
      quantEdgeApi.runEnsemble({ initial_capital: 1_000_000, start_date: "2026-06-28", end_date: "2026-12-28" }),
      quantEdgeApi.listExperiments(),
    ])
      .then(([acct, ens, exps]) => {
        if (!active) return;
        setAccount(acct);
        setEnsemble(ens);
        setExperiments(exps.experiments);
        setOffline(false);
      })
      .catch(() => {
        if (active) setOffline(true);
      });
    return () => {
      active = false;
    };
  }, [activeWorkspace.id, activeUserId]);

  const dailyRets = React.useMemo(() => {
    const curve = ensemble?.equity_curve ?? [];
    const out: { label: string; value: number }[] = [];
    for (let i = Math.max(1, curve.length - 30); i < curve.length; i++) {
      const prev = curve[i - 1].equity;
      out.push({ label: curve[i].date, value: prev > 0 ? curve[i].equity / prev - 1 : 0 });
    }
    return out;
  }, [ensemble]);

  const ensRet = ensemble?.metrics?.total_return ?? 0;
  const ensSharpe = ensemble?.metrics?.sharpe_ratio ?? 0;
  const ensDd = ensemble?.metrics?.max_drawdown ?? 0;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Performance Attribution"
        description={`Unified ₹10,00,000 paper account metrics, 3-strategy ensemble attribution vs NIFTY 50, and persisted backtest experiments (${activeWorkspace.name}).`}
        badge={
          <StatusBadge
            label={offline ? "Backend Offline" : "Live Backend Analytics · ₹10L INR"}
            tone={offline ? "warning" : "brand"}
            dot
          />
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link href="/backtesting">
                Backtesting
                <ArrowUpRight className="size-3.5" />
              </Link>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <Link href="/portfolio">
                Portfolio
                <ArrowUpRight className="size-3.5" />
              </Link>
            </Button>
            <Button variant="outline" size="sm" onClick={() => void loadAll()}>
              <RefreshCw className="size-3.5" />
              Refresh
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Live Paper Account Equity"
          value={formatMoney(account?.total_equity ?? 1_000_000, { decimals: 2 })}
          delta={account ? formatPercent(account.total_return_pct) : "—"}
          deltaTone={(account?.total_return_pct ?? 0) >= 0 ? "positive" : "negative"}
          href="/portfolio"
        />
        <MetricCard
          label="6M Ensemble Return (Sim)"
          value={formatPercent(ensRet)}
          delta={formatMoney((ensemble?.metrics?.final_equity ?? 1_000_000) - 1_000_000, { decimals: 0, signed: true })}
          deltaTone={ensRet >= 0 ? "positive" : "negative"}
          href="/backtesting"
        />
        <MetricCard label="Ensemble Sharpe Ratio" value={formatRatio(ensSharpe)} sublabel="Rf = 6.5% (India)" href="/experiments" />
        <MetricCard label="Ensemble Max Drawdown" value={formatPercent(ensDd)} deltaTone="negative" href="/risk" />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Card className="border-border bg-card xl:col-span-7">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">6-Month ₹10L Multi-Strategy Ensemble vs NIFTY 50</CardTitle>
            <CardDescription className="text-xs">{ensemble?.methodology ?? "Next-bar-open event-driven simulation"}</CardDescription>
          </CardHeader>
          <CardContent>
            {ensemble?.equity_curve?.length ? (
              <EquityCurveChart data={ensemble.equity_curve} currency="INR" showBenchmark height={270} />
            ) : (
              <div className="py-16 text-center text-xs text-muted-foreground">Loading ensemble performance curve...</div>
            )}
          </CardContent>
        </Card>

        <Card className="border-border bg-card xl:col-span-5">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Daily Returns — Last 30 Sessions</CardTitle>
            <CardDescription className="text-xs">Ensemble simulated session returns</CardDescription>
          </CardHeader>
          <CardContent>
            <PerformanceChart data={dailyRets} variant="bar" valueFormat="percent" isDateLabel height={270} />
          </CardContent>
        </Card>
      </div>

      {/* 3-Sleeve Attribution */}
      <Card className="border-border bg-card">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">Strategy Sleeve Attribution</CardTitle>
          <CardDescription className="text-xs">{ensemble?.disclaimer ?? "Illustrative statistical simulation"}</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border text-[11px] text-subtle uppercase">
                <th className="py-2">Sleeve</th>
                <th className="py-2 text-right">Weight</th>
                <th className="py-2 text-right">Allocated (₹)</th>
                <th className="py-2 text-right">Ending (₹)</th>
                <th className="py-2 text-right">Net P&amp;L (₹)</th>
                <th className="py-2 text-right">Return %</th>
                <th className="py-2 text-right">Sharpe</th>
                <th className="py-2 text-right">Max DD</th>
                <th className="py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {(ensemble?.sleeves ?? []).map((s) => (
                <tr key={s.strategy_key} className="transition-colors duration-150 hover:bg-surface-2/70">
                  <td className="py-2 font-semibold text-foreground">
                    <Link
                      href={`/backtesting?strategy=${encodeURIComponent(s.strategy_key)}`}
                      className="transition-colors hover:text-primary hover:underline"
                    >
                      {s.name}
                    </Link>
                  </td>
                  <td className="py-2 text-right num">{s.weight_pct}%</td>
                  <td className="py-2 text-right num">{formatMoney(s.allocated_capital_inr, { decimals: 0 })}</td>
                  <td className="py-2 text-right num">{formatMoney(s.ending_equity_inr, { decimals: 0 })}</td>
                  <td className={`py-2 text-right font-medium num ${s.net_pnl_inr >= 0 ? "text-positive" : "text-negative"}`}>
                    {formatMoney(s.net_pnl_inr, { decimals: 0, signed: true })}
                  </td>
                  <td className={`py-2 text-right num ${s.total_return >= 0 ? "text-positive" : "text-negative"}`}>
                    {formatPercent(s.total_return)}
                  </td>
                  <td className="py-2 text-right num">{formatRatio(s.sharpe_ratio)}</td>
                  <td className="py-2 text-right text-negative num">{formatPercent(s.max_drawdown)}</td>
                  <td className="py-2 text-right">
                    <Button variant="ghost" size="xs" className="text-primary" asChild>
                      <Link href={`/backtesting?strategy=${encodeURIComponent(s.strategy_key)}`}>
                        Backtest
                      </Link>
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Persisted Workspace Experiments */}
      <Card className="border-border bg-card">
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardTitle className="text-sm font-semibold">Saved Workspace Backtest Runs ({experiments.length})</CardTitle>
          <Link href="/experiments" className="inline-flex items-center gap-0.5 text-xs font-medium text-primary hover:underline">
            All Experiments
            <ArrowUpRight className="size-3" />
          </Link>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {experiments.length === 0 ? (
            <div className="py-6 text-center text-xs text-muted-foreground">No backtest runs saved in this workspace yet.</div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-[11px] text-subtle uppercase">
                  <th className="py-2">Run ID</th>
                  <th className="py-2">Strategy</th>
                  <th className="py-2">Instrument</th>
                  <th className="py-2">Source</th>
                  <th className="py-2 text-right">Return</th>
                  <th className="py-2 text-right">Sharpe</th>
                  <th className="py-2 text-right">Trades</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {experiments.slice(0, 10).map((e) => (
                  <tr key={e.run_id} className="transition-colors duration-150 hover:bg-surface-2/70">
                    <td className="py-2 font-mono text-[11px]">{e.run_id}</td>
                    <td className="py-2 font-medium text-foreground">{e.strategy_name}</td>
                    <td className="py-2">
                      <Link
                        href={`/markets?symbol=${encodeURIComponent(e.instrument_id)}`}
                        className="font-mono text-[11px] text-foreground transition-colors hover:text-primary hover:underline"
                      >
                        {e.instrument_id}
                      </Link>
                    </td>
                    <td className="py-2"><StatusBadge label={e.data_source_type} tone={e.data_source_type === "IMPORTED" ? "positive" : "neutral"} /></td>
                    <td className={`py-2 text-right num ${(e.metrics.total_return ?? 0) >= 0 ? "text-positive" : "text-negative"}`}>
                      {formatPercent(e.metrics.total_return ?? 0)}
                    </td>
                    <td className="py-2 text-right num">{formatRatio(e.metrics.sharpe_ratio ?? 0)}</td>
                    <td className="py-2 text-right num">{e.trades_count}</td>
                    <td className="py-2 text-right">
                      <Button variant="ghost" size="xs" className="text-primary" asChild>
                        <Link
                          href={`/backtesting?strategy=${encodeURIComponent(e.strategy_id || e.strategy_name)}&symbol=${encodeURIComponent(e.instrument_id)}`}
                        >
                          Re-Run
                        </Link>
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
