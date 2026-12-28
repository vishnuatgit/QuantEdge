"use client";

import * as React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { EquityCurveChart } from "@/components/charts/equity-curve-chart";
import { MonthlyReturnsHeatmap } from "@/components/charts/monthly-heatmap";
import { PerformanceChart } from "@/components/charts/performance-chart";
import { PageHeader } from "@/components/layout/page-header";
import { useQuantEdge } from "@/components/providers/quantedge-store";
import { MetricCard } from "@/components/shared/metric-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  getStrategyAttribution,
  PORTFOLIO_EQUITY_CURVE,
  PORTFOLIO_SUMMARY,
} from "@/data/portfolio";
import { annualReturns, monthlyReturns, simpleReturns } from "@/lib/analytics";
import { formatMoney, formatPercent, formatRatio } from "@/lib/format";

export default function PerformancePage() {
  const { strategies } = useQuantEdge();

  const equitySeries = PORTFOLIO_EQUITY_CURVE;
  const dailyRets = React.useMemo(() => {
    const vals = equitySeries.map((p) => p.equity);
    const rets = simpleReturns(vals);
    return rets.slice(-30).map((r, i) => ({
      label: equitySeries[equitySeries.length - 30 + i]?.date ?? "",
      value: r,
    }));
  }, [equitySeries]);

  const monthly = React.useMemo(
    () => monthlyReturns(equitySeries.map((p) => ({ date: p.date, value: p.equity }))),
    [equitySeries],
  );

  const annual = React.useMemo(
    () => annualReturns(equitySeries.map((p) => ({ date: p.date, value: p.equity }))),
    [equitySeries],
  );

  const benchAnnual = React.useMemo(
    () => annualReturns(equitySeries.map((p) => ({ date: p.date, value: p.benchmark }))),
    [equitySeries],
  );

  const attribution = React.useMemo(() => getStrategyAttribution(), []);

  const first = equitySeries[0];
  const last = equitySeries[equitySeries.length - 1];
  const cumPortfolio = last.equity / first.equity - 1;
  const cumBenchmark = last.benchmark / first.benchmark - 1;
  const excess = cumPortfolio - cumBenchmark;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Performance"
        description="Cumulative, daily, monthly and annual performance with benchmark comparison and strategy attribution."
        badge={<StatusBadge label="Simulated Returns" tone="brand" dot />}
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Cumulative Return"
          value={formatPercent(cumPortfolio)}
          delta={formatMoney(PORTFOLIO_SUMMARY.totalPnl, { compact: true, signed: true })}
          deltaTone={cumPortfolio >= 0 ? "positive" : "negative"}
        />
        <MetricCard
          label="Benchmark (NIFTY 50)"
          value={formatPercent(cumBenchmark)}
          sublabel="Same window"
        />
        <MetricCard
          label="Excess Return (Active)"
          value={formatPercent(excess)}
          deltaTone={excess >= 0 ? "positive" : "negative"}
          sublabel="Portfolio − Benchmark"
        />
        <MetricCard
          label="Positive Months"
          value={`${monthly.filter((m) => m.value > 0).length} / ${monthly.length}`}
          sublabel={`${((monthly.filter((m) => m.value > 0).length / Math.max(monthly.length, 1)) * 100).toFixed(0)}% hit rate`}
        />
      </div>

      {/* Cumulative vs Benchmark */}
      <Card className="border-border bg-card">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">
            Cumulative Performance vs Benchmark (Simulated)
          </CardTitle>
          <CardDescription className="text-xs">
            Inception-to-date equity curve compared with rebased NIFTY 50
          </CardDescription>
        </CardHeader>
        <CardContent>
          <EquityCurveChart data={equitySeries} currency="INR" showBenchmark height={290} />
        </CardContent>
      </Card>

      <Tabs defaultValue="daily" className="space-y-3">
        <TabsList className="bg-surface-2">
          <TabsTrigger value="daily" className="text-xs">
            Daily Returns (30D)
          </TabsTrigger>
          <TabsTrigger value="monthly" className="text-xs">
            Monthly Heatmap
          </TabsTrigger>
          <TabsTrigger value="annual" className="text-xs">
            Annual Performance
          </TabsTrigger>
        </TabsList>

        <TabsContent value="daily">
          <Card className="border-border bg-card">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold">Daily Returns — Last 30 Sessions</CardTitle>
            </CardHeader>
            <CardContent>
              <PerformanceChart data={dailyRets} variant="bar" valueFormat="percent" isDateLabel height={240} />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="monthly">
          <Card className="border-border bg-card">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold">Calendar Month Returns</CardTitle>
            </CardHeader>
            <CardContent>
              <MonthlyReturnsHeatmap data={monthly} />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="annual">
          <Card className="border-border bg-card">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold">Annual Performance Comparison</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border text-[11px] font-semibold tracking-wider text-subtle uppercase">
                    <th className="px-3 py-2">Calendar Year</th>
                    <th className="px-3 py-2 text-right">Portfolio (Sim)</th>
                    <th className="px-3 py-2 text-right">NIFTY 50 (Sim)</th>
                    <th className="px-3 py-2 text-right">Active Spread</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {annual.map((a) => {
                    const bm = benchAnnual.find((b) => b.year === a.year)?.value ?? 0;
                    const spread = a.value - bm;
                    return (
                      <tr key={a.year}>
                        <td className="px-3 py-2.5 font-semibold text-foreground num">{a.year}</td>
                        <td
                          className={`px-3 py-2.5 text-right font-semibold num ${
                            a.value >= 0 ? "text-positive" : "text-negative"
                          }`}
                        >
                          {formatPercent(a.value)}
                        </td>
                        <td className="px-3 py-2.5 text-right text-muted-foreground num">
                          {formatPercent(bm)}
                        </td>
                        <td
                          className={`px-3 py-2.5 text-right font-medium num ${
                            spread >= 0 ? "text-positive" : "text-negative"
                          }`}
                        >
                          {formatPercent(spread)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Strategy Comparison + Attribution */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Card className="border-border bg-card xl:col-span-6">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Strategy Comparison (Simulated Return)</CardTitle>
            <CardDescription className="text-xs">
              Historical demonstration return across all strategies in the workspace
            </CardDescription>
          </CardHeader>
          <CardContent className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={strategies.slice(0, 7).map((s) => ({
                  name: s.name.split(" ").slice(0, 2).join(" "),
                  value: s.simulatedReturn,
                  sharpe: s.sharpe,
                }))}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 16, bottom: 4 }}
              >
                <CartesianGrid stroke="#27364b" strokeDasharray="3 3" strokeOpacity={0.5} horizontal={false} />
                <XAxis
                  type="number"
                  tickFormatter={(v: number) => `${(v * 100).toFixed(0)}%`}
                  tick={{ fill: "#718096", fontSize: 11 }}
                  axisLine={{ stroke: "#27364b" }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  tick={{ fill: "#a5b4c7", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={118}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const row = payload[0].payload as { name: string; value: number; sharpe: number };
                    return (
                      <div className="rounded-md border border-border bg-popover/95 px-2.5 py-1.5 text-xs shadow-lg num">
                        <div className="font-semibold text-foreground">{row.name}</div>
                        <div className="text-positive">Return: {formatPercent(row.value)}</div>
                        <div className="text-muted-foreground">Sharpe: {formatRatio(row.sharpe)}</div>
                      </div>
                    );
                  }}
                />
                <Bar dataKey="value" radius={[0, 4, 4, 0]} isAnimationActive={false}>
                  {strategies.slice(0, 7).map((s) => (
                    <Cell key={s.id} fill={s.simulatedReturn >= 0 ? "#54d6c4" : "#f16c75"} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="border-border bg-card xl:col-span-6">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Performance Attribution</CardTitle>
            <CardDescription className="text-xs">
              Unrealized P&amp;L contribution by active strategy sleeve
            </CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-[11px] font-semibold tracking-wider text-subtle uppercase">
                  <th className="px-2 py-2">Strategy Sleeve</th>
                  <th className="px-2 py-2 text-right">Weight</th>
                  <th className="px-2 py-2 text-right">Return</th>
                  <th className="px-2 py-2 text-right">P&amp;L (INR)</th>
                  <th className="px-2 py-2 text-right">Contrib.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {attribution.map((row) => (
                  <tr key={row.strategyId}>
                    <td className="px-2 py-2.5">
                      <div className="font-medium text-foreground">{row.name}</div>
                      <div className="text-[10px] text-subtle">{row.category}</div>
                    </td>
                    <td className="px-2 py-2.5 text-right text-muted-foreground num">
                      {formatPercent(row.weight, { signed: false, decimals: 1 })}
                    </td>
                    <td
                      className={`px-2 py-2.5 text-right font-medium num ${
                        row.returnPct >= 0 ? "text-positive" : "text-negative"
                      }`}
                    >
                      {formatPercent(row.returnPct)}
                    </td>
                    <td
                      className={`px-2 py-2.5 text-right font-semibold num ${
                        row.pnl >= 0 ? "text-positive" : "text-negative"
                      }`}
                    >
                      {formatMoney(row.pnl, { decimals: 0, signed: true })}
                    </td>
                    <td className="px-2 py-2.5 text-right text-primary num">
                      {formatPercent(row.contributionPct)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
