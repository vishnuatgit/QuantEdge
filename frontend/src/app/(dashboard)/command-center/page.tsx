"use client";

import * as React from "react";
import Link from "next/link";
import {
  Activity,
  ArrowUpRight,
  Briefcase,
  FlaskConical,
  ShieldAlert,
  TrendingUp,
  Wallet,
} from "lucide-react";

import { AllocationChart } from "@/components/charts/allocation-chart";
import { CHART_PERIODS, EquityCurveChart } from "@/components/charts/equity-curve-chart";
import { useQuantEdge } from "@/components/providers/quantedge-store";
import { MetricCard } from "@/components/shared/metric-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DEMO_AS_OF_LABEL } from "@/constants/app";
import { getInstrument } from "@/data/market";
import { RECENT_ACTIVITY } from "@/data/mock/orders";
import {
  ASSET_ALLOCATION,
  convertToDisplayCurrency,
  getPortfolioSeries,
  getStrategyAttribution,
  PORTFOLIO_SUMMARY,
} from "@/data/portfolio";
import { PORTFOLIO_RISK_METRICS } from "@/data/risk";
import { formatMoney, formatPercent, formatPrice, formatRatio, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ChartPeriod } from "@/types";

const BENCHMARK_WATCH = ["NIFTY50", "BANKNIFTY", "SPX", "NDX", "BTC-USD", "USDINR"];

export default function CommandCenterPage() {
  const { activeWorkspace, settings, strategies, watchlists } = useQuantEdge();
  const [period, setPeriod] = React.useState<ChartPeriod>(settings.dashboard.defaultPeriod);
  const [showBenchmark, setShowBenchmark] = React.useState<boolean>(
    settings.dashboard.showBenchmark,
  );

  const currency = settings.baseCurrency;
  const locale = settings.numberLocale;
  const conv = (v: number) => convertToDisplayCurrency(v, currency);

  const rawSeries = React.useMemo(() => getPortfolioSeries(period), [period]);
  const displaySeries = React.useMemo(
    () =>
      rawSeries.map((pt) => ({
        date: pt.date,
        equity: conv(pt.equity),
        benchmark: conv(pt.benchmark),
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rawSeries, currency],
  );

  const periodStart = displaySeries[0]?.equity ?? 1;
  const periodEnd = displaySeries[displaySeries.length - 1]?.equity ?? periodStart;
  const periodReturn = periodStart > 0 ? periodEnd / periodStart - 1 : 0;

  const strategyAttribution = React.useMemo(() => getStrategyAttribution(), []);
  const activeStrategiesCount = strategies.filter((s) => s.status === "active").length;
  const primaryWatchlist = watchlists[0];
  const sections = settings.dashboard.sections;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-border/70 pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
              Good evening, {settings.displayName.split(" ")[0]}
            </h1>
            <StatusBadge label="Simulated Portfolio" tone="brand" dot />
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {DEMO_AS_OF_LABEL} · Workspace:{" "}
            <span className="font-medium text-foreground">{activeWorkspace.name}</span> · NSE Closed
            (Sim) · US &amp; Crypto Open (Sim)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link href="/strategy-lab">
              <FlaskConical className="size-3.5" />
              New Strategy
            </Link>
          </Button>
          <Button size="sm" asChild>
            <Link href="/backtesting">
              <Activity className="size-3.5" />
              Backtesting Studio
            </Link>
          </Button>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <MetricCard
          label="Total Portfolio Value"
          value={formatMoney(conv(PORTFOLIO_SUMMARY.totalValue), { currency, locale, decimals: 0 })}
          delta={`${formatPercent(PORTFOLIO_SUMMARY.totalReturnPct)} inception`}
          deltaTone={PORTFOLIO_SUMMARY.totalReturnPct >= 0 ? "positive" : "negative"}
          sublabel="Simulated"
          icon={Briefcase}
        />
        <MetricCard
          label="Today's P&L"
          value={formatMoney(conv(PORTFOLIO_SUMMARY.dayPnl), {
            currency,
            locale,
            decimals: 0,
            signed: true,
          })}
          delta={formatPercent(PORTFOLIO_SUMMARY.dayPnlPct)}
          deltaTone={PORTFOLIO_SUMMARY.dayPnl >= 0 ? "positive" : "negative"}
          sublabel="1D change"
          icon={TrendingUp}
        />
        <MetricCard
          label="Total Return"
          value={formatPercent(PORTFOLIO_SUMMARY.totalReturnPct)}
          delta={formatMoney(conv(PORTFOLIO_SUMMARY.totalPnl), {
            currency,
            locale,
            compact: true,
            signed: true,
          })}
          deltaTone={PORTFOLIO_SUMMARY.totalPnl >= 0 ? "positive" : "negative"}
          sublabel={`Sharpe ${formatRatio(PORTFOLIO_RISK_METRICS.sharpe)}`}
          icon={Activity}
        />
        <MetricCard
          label="Active Strategies"
          value={`${activeStrategiesCount} / ${strategies.length}`}
          delta={`${strategies.reduce((a, s) => a + s.signalsToday, 0)} signals today`}
          deltaTone="neutral"
          sublabel="Paper execution"
          icon={FlaskConical}
        />
        <MetricCard
          label="Available Capital"
          value={formatMoney(conv(PORTFOLIO_SUMMARY.availableCapital), {
            currency,
            locale,
            decimals: 0,
          })}
          delta={`${formatPercent(
            PORTFOLIO_SUMMARY.availableCapital / PORTFOLIO_SUMMARY.totalValue,
            { signed: false, decimals: 1 },
          )} cash`}
          deltaTone="neutral"
          sublabel="Ready to deploy"
          icon={Wallet}
        />
      </div>

      {/* Main Chart + Portfolio Allocation */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Card className="border-border bg-card xl:col-span-8">
          <CardHeader className="flex flex-col gap-3 pb-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <CardTitle className="text-sm font-semibold">Portfolio Equity Curve</CardTitle>
                <StatusBadge
                  label={`${period}: ${formatPercent(periodReturn)}`}
                  tone={periodReturn >= 0 ? "positive" : "negative"}
                  className="num"
                />
              </div>
              <CardDescription className="text-xs">
                Simulated net liquidation value vs rebased NIFTY 50 benchmark
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowBenchmark((v) => !v)}
                className={cn(
                  "rounded-md border px-2 py-1 text-[11px] font-medium transition-colors",
                  showBenchmark
                    ? "border-info/40 bg-info/10 text-info"
                    : "border-border bg-surface-2 text-subtle hover:text-foreground",
                )}
              >
                NIFTY 50
              </button>
              <div className="inline-flex rounded-md border border-border bg-surface-2 p-0.5">
                {CHART_PERIODS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPeriod(p)}
                    className={cn(
                      "rounded px-2 py-0.5 text-[11px] font-medium transition-colors",
                      period === p
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <EquityCurveChart
              data={displaySeries}
              currency={currency}
              showBenchmark={showBenchmark}
              isIntraday={period === "1D"}
              height={300}
            />
          </CardContent>
        </Card>

        {sections.allocation && (
          <Card className="border-border bg-card xl:col-span-4">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <div>
                <CardTitle className="text-sm font-semibold">Portfolio Allocation</CardTitle>
                <CardDescription className="text-xs">By asset class &amp; cash sleeve</CardDescription>
              </div>
              <Link
                href="/portfolio"
                className="inline-flex items-center gap-0.5 text-xs font-medium text-primary hover:underline"
              >
                Details
                <ArrowUpRight className="size-3" />
              </Link>
            </CardHeader>
            <CardContent className="pt-2">
              <AllocationChart
                slices={ASSET_ALLOCATION.map((s) => ({ ...s, value: conv(s.value) }))}
                currency={currency}
              />
            </CardContent>
          </Card>
        )}
      </div>

      {/* Strategy Performance + Risk Overview + Strategy Health */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {sections.strategyPerformance && (
          <Card className="border-border bg-card lg:col-span-6">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <div>
                <CardTitle className="text-sm font-semibold">Strategy Performance</CardTitle>
                <CardDescription className="text-xs">
                  Simulated unrealized P&amp;L &amp; capital allocation by systematic sleeve
                </CardDescription>
              </div>
              <Link
                href="/strategies"
                className="inline-flex items-center gap-0.5 text-xs font-medium text-primary hover:underline"
              >
                Library
                <ArrowUpRight className="size-3" />
              </Link>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {strategyAttribution.map((st) => (
                <div
                  key={st.strategyId}
                  className="flex items-center justify-between gap-3 rounded-md border border-border/60 bg-surface-2/40 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium text-foreground">{st.name}</div>
                    <div className="text-[11px] text-subtle">
                      {st.category} · {formatPercent(st.weight, { signed: false, decimals: 1 })} of
                      portfolio
                    </div>
                  </div>
                  <div className="text-right num">
                    <div
                      className={
                        st.pnl >= 0 ? "font-semibold text-positive" : "font-semibold text-negative"
                      }
                    >
                      {formatMoney(conv(st.pnl), {
                        currency,
                        locale,
                        decimals: 0,
                        signed: true,
                      })}
                    </div>
                    <div className="text-[11px] text-subtle">{formatPercent(st.returnPct)}</div>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {sections.riskOverview && (
          <Card className="border-border bg-card lg:col-span-3">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <div>
                <CardTitle className="flex items-center gap-1.5 text-sm font-semibold">
                  <ShieldAlert className="size-4 text-warning" />
                  Risk Overview
                </CardTitle>
                <CardDescription className="text-xs">Simulated portfolio risk</CardDescription>
              </div>
              <Link
                href="/risk"
                className="inline-flex items-center gap-0.5 text-xs font-medium text-primary hover:underline"
              >
                Full
                <ArrowUpRight className="size-3" />
              </Link>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs">
              {[
                {
                  label: "Ann. Volatility",
                  val: formatPercent(PORTFOLIO_RISK_METRICS.volatility, { signed: false }),
                },
                {
                  label: "Max Drawdown",
                  val: formatPercent(PORTFOLIO_RISK_METRICS.maxDrawdown),
                  tone: "text-negative",
                },
                {
                  label: "Daily VaR (95%)",
                  val: formatMoney(conv(PORTFOLIO_RISK_METRICS.var95Inr), {
                    currency,
                    compact: true,
                  }),
                },
                {
                  label: "CVaR / ES (95%)",
                  val: formatMoney(conv(PORTFOLIO_RISK_METRICS.cvar95Inr), {
                    currency,
                    compact: true,
                  }),
                },
                {
                  label: "Portfolio Beta",
                  val: formatRatio(PORTFOLIO_RISK_METRICS.beta),
                },
                {
                  label: "Sortino Ratio",
                  val: formatRatio(PORTFOLIO_RISK_METRICS.sortino),
                  tone: "text-positive",
                },
              ].map((item) => (
                <div
                  key={item.label}
                  className="flex items-center justify-between border-b border-border/50 pb-2 last:border-0 last:pb-0"
                >
                  <span className="text-muted-foreground">{item.label}</span>
                  <span className={cn("font-semibold num text-foreground", item.tone)}>
                    {item.val}
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {sections.strategyHealth && (
          <Card className="border-border bg-card lg:col-span-3">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <div>
                <CardTitle className="text-sm font-semibold">Strategy Health</CardTitle>
                <CardDescription className="text-xs">Execution engine status (Sim)</CardDescription>
              </div>
              <Link
                href="/execution"
                className="inline-flex items-center gap-0.5 text-xs font-medium text-primary hover:underline"
              >
                Monitor
                <ArrowUpRight className="size-3" />
              </Link>
            </CardHeader>
            <CardContent className="space-y-2">
              {strategies.slice(0, 6).map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between gap-2 rounded-md border border-border/50 bg-surface-2/40 px-2.5 py-1.5 text-xs"
                >
                  <span className="truncate font-medium text-foreground">{s.name}</span>
                  <StatusBadge
                    label={s.health}
                    tone={
                      s.health === "healthy"
                        ? "positive"
                        : s.health === "degraded"
                          ? "warning"
                          : "neutral"
                    }
                    dot
                  />
                </div>
              ))}
            </CardContent>
          </Card>
        )}
      </div>

      {/* Market Overview + Watchlist + Recent Activity */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {sections.marketOverview && (
          <Card className="border-border bg-card lg:col-span-4">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <div>
                <CardTitle className="text-sm font-semibold">Market Overview</CardTitle>
                <CardDescription className="text-xs">Key global benchmarks (Demo)</CardDescription>
              </div>
              <Link
                href="/markets"
                className="inline-flex items-center gap-0.5 text-xs font-medium text-primary hover:underline"
              >
                All Markets
                <ArrowUpRight className="size-3" />
              </Link>
            </CardHeader>
            <CardContent className="divide-y divide-border/50">
              {BENCHMARK_WATCH.map((sym) => {
                const inst = getInstrument(sym);
                if (!inst) return null;
                return (
                  <Link
                    key={sym}
                    href={`/markets?symbol=${encodeURIComponent(sym)}`}
                    className="flex items-center justify-between py-2 text-xs transition-colors hover:bg-surface-2/40"
                  >
                    <div>
                      <div className="font-semibold text-foreground">{inst.displaySymbol}</div>
                      <div className="text-[11px] text-subtle">{inst.exchange}</div>
                    </div>
                    <div className="text-right num">
                      <div className="font-medium text-foreground">
                        {formatPrice(inst.price, inst.currency, inst.decimals)}
                      </div>
                      <div className={inst.changePct >= 0 ? "text-positive" : "text-negative"}>
                        {formatPercent(inst.changePct)}
                      </div>
                    </div>
                  </Link>
                );
              })}
            </CardContent>
          </Card>
        )}

        {sections.watchlist && primaryWatchlist && (
          <Card className="border-border bg-card lg:col-span-4">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <div>
                <CardTitle className="text-sm font-semibold">{primaryWatchlist.name}</CardTitle>
                <CardDescription className="text-xs">Active watchlist snapshot</CardDescription>
              </div>
              <Link
                href="/watchlists"
                className="inline-flex items-center gap-0.5 text-xs font-medium text-primary hover:underline"
              >
                Manage
                <ArrowUpRight className="size-3" />
              </Link>
            </CardHeader>
            <CardContent className="divide-y divide-border/50">
              {primaryWatchlist.symbols.slice(0, 6).map((sym) => {
                const inst = getInstrument(sym);
                if (!inst) return null;
                return (
                  <div key={sym} className="flex items-center justify-between py-2 text-xs">
                    <div>
                      <div className="font-semibold text-foreground">{inst.displaySymbol}</div>
                      <div className="max-w-[140px] truncate text-[11px] text-subtle">
                        {inst.name}
                      </div>
                    </div>
                    <div className="text-right num">
                      <div className="font-medium text-foreground">
                        {formatPrice(inst.price, inst.currency, inst.decimals)}
                      </div>
                      <div className={inst.changePct >= 0 ? "text-positive" : "text-negative"}>
                        {formatPercent(inst.changePct)}
                      </div>
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        )}

        {sections.recentActivity && (
          <Card className="border-border bg-card lg:col-span-4">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <div>
                <CardTitle className="text-sm font-semibold">Recent Activity</CardTitle>
                <CardDescription className="text-xs">Signals, fills &amp; risk events</CardDescription>
              </div>
              <Link
                href="/execution"
                className="inline-flex items-center gap-0.5 text-xs font-medium text-primary hover:underline"
              >
                Blotter
                <ArrowUpRight className="size-3" />
              </Link>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {RECENT_ACTIVITY.slice(0, 6).map((act) => (
                <Link
                  key={act.id}
                  href={act.href ?? "/execution"}
                  className="block rounded-md border border-border/50 bg-surface-2/40 px-2.5 py-2 text-xs transition-colors hover:border-border hover:bg-surface-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium text-foreground">{act.title}</span>
                    <span className="shrink-0 text-[10px] text-subtle">
                      {formatRelative(act.timestamp, "2026-12-28T15:45:00+05:30")}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{act.detail}</p>
                </Link>
              ))}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
