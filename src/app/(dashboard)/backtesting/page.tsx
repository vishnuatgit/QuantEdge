"use client";

import * as React from "react";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Download, Info, Play } from "lucide-react";
import { toast } from "sonner";

import { DrawdownChart } from "@/components/charts/drawdown-chart";
import { EquityCurveChart } from "@/components/charts/equity-curve-chart";
import { MonthlyReturnsHeatmap } from "@/components/charts/monthly-heatmap";
import { PageHeader } from "@/components/layout/page-header";
import { useQuantEdge } from "@/components/providers/quantedge-store";
import { DateRangeSelector } from "@/components/shared/filter-bar";
import { MetricCard } from "@/components/shared/metric-card";
import { LoadingState } from "@/components/shared/states";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DEFAULT_BACKTEST_CONFIG, generateDemoBacktest } from "@/data/backtest";
import { INSTRUMENTS } from "@/data/market";
import { downloadCsv } from "@/lib/csv";
import { formatDate, formatMoney, formatPercent, formatPrice, formatRatio } from "@/lib/format";
import type { BacktestConfig, BacktestResult, Timeframe } from "@/types";

function BacktestingContent() {
  const searchParams = useSearchParams();
  const { strategies } = useQuantEdge();

  const [config, setConfig] = React.useState<BacktestConfig>(() => ({
    ...DEFAULT_BACKTEST_CONFIG,
    strategyId: searchParams.get("strategy") ?? DEFAULT_BACKTEST_CONFIG.strategyId,
    symbol: searchParams.get("symbol") ?? DEFAULT_BACKTEST_CONFIG.symbol,
  }));

  const [result, setResult] = React.useState<BacktestResult>(() => generateDemoBacktest(config));
  const [isRunning, setIsRunning] = React.useState(false);

  const runDemoBacktest = () => {
    setIsRunning(true);
    window.setTimeout(() => {
      const next = generateDemoBacktest(config);
      setResult(next);
      setIsRunning(false);
      toast.success("Demonstration backtest results updated (simulated output)");
    }, 350);
  };

  const exportTrades = () => {
    downloadCsv(
      `quantedge-demo-backtest-${result.config.symbol}.csv`,
      result.trades.map((t) => ({
        TradeID: t.id,
        Side: t.side,
        EntryDate: t.entryDate,
        ExitDate: t.exitDate,
        EntryPrice: t.entryPrice,
        ExitPrice: t.exitPrice,
        Quantity: t.quantity,
        PnL: t.pnl,
        ReturnPct: (t.returnPct * 100).toFixed(2),
        HoldingDays: t.holdingDays,
      })),
    );
    toast.info("Exported demonstration trade log CSV");
  };

  const m = result.metrics;
  const benchEnd = result.series[result.series.length - 1]?.benchmark ?? config.startingCapital;
  const benchReturn = benchEnd / config.startingCapital - 1;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Backtesting Studio"
        description="Configure parameters and inspect clearly labelled demonstration tearsheets, drawdowns and trade logs."
        badge={<StatusBadge label="Demonstration Results Only" tone="warning" dot />}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={exportTrades}>
              <Download className="size-3.5" />
              Export CSV
            </Button>
            <Button size="sm" onClick={runDemoBacktest} disabled={isRunning}>
              <Play className="size-3.5" />
              {isRunning ? "Generating Demo..." : "Run Backtest"}
            </Button>
          </>
        }
      />

      {/* Explicit demonstration notice */}
      <div className="flex items-start gap-2.5 rounded-lg border border-warning/30 bg-warning/8 px-3.5 py-2.5 text-xs text-muted-foreground">
        <Info className="mt-0.5 size-4 shrink-0 text-warning" />
        <p>
          <strong className="font-semibold text-foreground">Simulated Prototype Output:</strong>{" "}
          Clicking <span className="font-medium text-foreground">Run Backtest</span> generates
          deterministic demonstration results to illustrate the analytics workflow. No real historical
          order-book simulation engine is executed in Phase 1.
        </p>
      </div>

      {/* Configuration Panel */}
      <Card className="border-border bg-card">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold">Backtest Configuration</CardTitle>
          <CardDescription className="text-xs">
            Strategy, instrument, capital, date range, execution costs and benchmark
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1.5">
            <Label className="text-xs">Strategy</Label>
            <Select
              value={config.strategyId}
              onValueChange={(v) => setConfig((c) => ({ ...c, strategyId: v }))}
            >
              <SelectTrigger className="h-8 bg-surface-2 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {strategies.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">Instrument</Label>
            <Select
              value={config.symbol}
              onValueChange={(v) => setConfig((c) => ({ ...c, symbol: v }))}
            >
              <SelectTrigger className="h-8 bg-surface-2 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {INSTRUMENTS.slice(0, 20).map((i) => (
                  <SelectItem key={i.symbol} value={i.symbol}>
                    {i.displaySymbol} — {i.exchange}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">Starting Capital (INR)</Label>
            <Input
              type="number"
              step={100000}
              value={config.startingCapital}
              onChange={(e) =>
                setConfig((c) => ({
                  ...c,
                  startingCapital: Math.max(50_000, Number(e.target.value) || 1_000_000),
                }))
              }
              className="h-8 bg-surface-2 text-xs num"
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">Benchmark</Label>
            <Select
              value={config.benchmark}
              onValueChange={(v) => setConfig((c) => ({ ...c, benchmark: v }))}
            >
              <SelectTrigger className="h-8 bg-surface-2 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="NIFTY50">NIFTY 50</SelectItem>
                <SelectItem value="BANKNIFTY">BANKNIFTY</SelectItem>
                <SelectItem value="SPX">S&amp;P 500</SelectItem>
                <SelectItem value="NDX">NASDAQ-100</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <Label className="text-xs">Date Range</Label>
            <DateRangeSelector
              startDate={config.startDate}
              endDate={config.endDate}
              onStartDateChange={(startDate) => setConfig((c) => ({ ...c, startDate }))}
              onEndDateChange={(endDate) => setConfig((c) => ({ ...c, endDate }))}
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">Timeframe</Label>
            <Select
              value={config.timeframe}
              onValueChange={(v) => setConfig((c) => ({ ...c, timeframe: v as Timeframe }))}
            >
              <SelectTrigger className="h-8 bg-surface-2 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(["15m", "1H", "4H", "1D", "1W"] as Timeframe[]).map((tf) => (
                  <SelectItem key={tf} value={tf}>
                    {tf}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1.5">
              <Label className="text-xs">Comm. (bps)</Label>
              <Input
                type="number"
                value={config.commissionBps}
                onChange={(e) =>
                  setConfig((c) => ({ ...c, commissionBps: Number(e.target.value) || 0 }))
                }
                className="h-8 bg-surface-2 text-xs num"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Slip. (bps)</Label>
              <Input
                type="number"
                value={config.slippageBps}
                onChange={(e) =>
                  setConfig((c) => ({ ...c, slippageBps: Number(e.target.value) || 0 }))
                }
                className="h-8 bg-surface-2 text-xs num"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Metrics grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <MetricCard
          label="Total Return (Demo)"
          value={formatPercent(m.totalReturn)}
          delta={`vs ${formatPercent(benchReturn)} benchmark`}
          deltaTone={m.totalReturn >= benchReturn ? "positive" : "negative"}
        />
        <MetricCard label="CAGR" value={formatPercent(m.cagr)} sublabel="Annualised" />
        <MetricCard
          label="Sharpe Ratio"
          value={formatRatio(m.sharpe)}
          sublabel={`Sortino ${formatRatio(m.sortino)}`}
        />
        <MetricCard
          label="Max Drawdown"
          value={formatPercent(m.maxDrawdown)}
          deltaTone="negative"
          sublabel={`Calmar ${formatRatio(m.calmar)}`}
        />
        <MetricCard
          label="Win Rate"
          value={formatPercent(m.winRate, { signed: false, decimals: 1 })}
          sublabel={`${m.totalTrades} demo trades`}
        />
        <MetricCard label="Profit Factor" value={formatRatio(m.profitFactor)} sublabel="Gross P / L" />
        <MetricCard
          label="Sortino Ratio"
          value={formatRatio(m.sortino)}
          sublabel={`Vol ${formatPercent(m.volatility, { signed: false, decimals: 1 })}`}
        />
        <MetricCard
          label="Total Trades"
          value={String(m.totalTrades)}
          sublabel={`Avg hold ${m.avgHoldingDays.toFixed(1)}d`}
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Card className="border-border bg-card xl:col-span-7">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">
              Equity Curve vs Benchmark (Demo)
            </CardTitle>
            <CardDescription className="text-xs">
              Simulated strategy equity compared with rebased {result.config.benchmark}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <EquityCurveChart data={result.series} currency="INR" showBenchmark height={270} />
          </CardContent>
        </Card>

        <Card className="border-border bg-card xl:col-span-5">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Underwater Drawdown Curve</CardTitle>
            <CardDescription className="text-xs">
              Peak-to-trough decline over the demonstration window
            </CardDescription>
          </CardHeader>
          <CardContent>
            <DrawdownChart
              data={result.series.map((s) => ({ date: s.date, drawdown: s.drawdown }))}
              height={270}
            />
          </CardContent>
        </Card>
      </div>

      {/* Tables Tabs */}
      <Tabs defaultValue="trades" className="space-y-3">
        <TabsList className="bg-surface-2">
          <TabsTrigger value="trades" className="text-xs">
            Trade History ({result.trades.length})
          </TabsTrigger>
          <TabsTrigger value="monthly" className="text-xs">
            Monthly Returns Heatmap
          </TabsTrigger>
          <TabsTrigger value="breakdown" className="text-xs">
            Performance Breakdown
          </TabsTrigger>
        </TabsList>

        <TabsContent value="trades">
          <div className="overflow-x-auto rounded-lg border border-border bg-card">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border bg-surface-2/60 text-[11px] font-semibold tracking-wider text-subtle uppercase">
                  <th className="px-3 py-2.5">Trade ID</th>
                  <th className="px-3 py-2.5">Side</th>
                  <th className="px-3 py-2.5">Entry</th>
                  <th className="px-3 py-2.5">Exit</th>
                  <th className="px-3 py-2.5 text-right">Qty</th>
                  <th className="px-3 py-2.5 text-right">Entry Price</th>
                  <th className="px-3 py-2.5 text-right">Exit Price</th>
                  <th className="px-3 py-2.5 text-right">P&amp;L</th>
                  <th className="px-3 py-2.5 text-right">Return</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {result.trades.slice(0, 20).map((t) => (
                  <tr key={t.id} className="hover:bg-surface-2/40">
                    <td className="px-3 py-2 font-mono text-[11px] text-foreground">{t.id}</td>
                    <td className="px-3 py-2">
                      <StatusBadge
                        label={t.side}
                        tone={t.side === "LONG" ? "positive" : "warning"}
                      />
                    </td>
                    <td className="px-3 py-2 text-subtle num">{formatDate(t.entryDate)}</td>
                    <td className="px-3 py-2 text-subtle num">{formatDate(t.exitDate)}</td>
                    <td className="px-3 py-2 text-right num">{t.quantity}</td>
                    <td className="px-3 py-2 text-right num">{formatPrice(t.entryPrice, "INR")}</td>
                    <td className="px-3 py-2 text-right num">{formatPrice(t.exitPrice, "INR")}</td>
                    <td
                      className={`px-3 py-2 text-right font-medium num ${
                        t.pnl >= 0 ? "text-positive" : "text-negative"
                      }`}
                    >
                      {formatMoney(t.pnl, { currency: "INR", decimals: 0, signed: true })}
                    </td>
                    <td
                      className={`px-3 py-2 text-right font-medium num ${
                        t.returnPct >= 0 ? "text-positive" : "text-negative"
                      }`}
                    >
                      {formatPercent(t.returnPct)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </TabsContent>

        <TabsContent value="monthly">
          <Card className="border-border bg-card">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold">Monthly Returns Heatmap (Demo)</CardTitle>
            </CardHeader>
            <CardContent>
              <MonthlyReturnsHeatmap data={result.monthly} />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="breakdown">
          <Card className="border-border bg-card">
            <CardContent className="grid grid-cols-1 gap-3 pt-4 text-xs sm:grid-cols-2 lg:grid-cols-3">
              {[
                { label: "Starting Capital", val: formatMoney(config.startingCapital, { decimals: 0 }) },
                {
                  label: "Ending Equity (Demo)",
                  val: formatMoney(result.series[result.series.length - 1]?.equity ?? 0, {
                    decimals: 0,
                  }),
                },
                { label: "Benchmark Return", val: formatPercent(benchReturn) },
                { label: "Excess Return (Alpha Proxy)", val: formatPercent(m.totalReturn - benchReturn) },
                { label: "Average Trade Return", val: formatPercent(m.avgTradeReturn) },
                { label: "Best Simulated Trade", val: formatPercent(m.bestTrade) },
                { label: "Worst Simulated Trade", val: formatPercent(m.worstTrade) },
                { label: "Average Holding Period", val: `${m.avgHoldingDays.toFixed(1)} days` },
                { label: "Market Exposure", val: formatPercent(m.exposure, { signed: false, decimals: 0 }) },
              ].map((row) => (
                <div
                  key={row.label}
                  className="flex items-center justify-between rounded-md border border-border/60 bg-surface-2/40 px-3 py-2"
                >
                  <span className="text-muted-foreground">{row.label}</span>
                  <span className="font-semibold text-foreground num">{row.val}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

export default function BacktestingPage() {
  return (
    <Suspense fallback={<LoadingState rows={6} />}>
      <BacktestingContent />
    </Suspense>
  );
}
