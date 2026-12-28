"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, Briefcase, Coins, PiggyBank, TrendingUp, Wallet } from "lucide-react";

import { AllocationChart } from "@/components/charts/allocation-chart";
import { CHART_PERIODS, EquityCurveChart } from "@/components/charts/equity-curve-chart";
import { PageHeader } from "@/components/layout/page-header";
import { useQuantEdge } from "@/components/providers/quantedge-store";
import { MetricCard } from "@/components/shared/metric-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { PositionsTable } from "@/components/tables/positions-table";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import {
  ASSET_ALLOCATION,
  convertToDisplayCurrency,
  getPortfolioSeries,
  PORTFOLIO_SUMMARY,
  POSITIONS,
  SECTOR_EXPOSURE,
} from "@/data/portfolio";
import { PORTFOLIO_RISK_METRICS } from "@/data/risk";
import { formatMoney, formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ChartPeriod } from "@/types";

export default function PortfolioOverviewPage() {
  const { settings } = useQuantEdge();
  const [period, setPeriod] = React.useState<ChartPeriod>("1Y");
  const currency = settings.baseCurrency;
  const locale = settings.numberLocale;
  const conv = (v: number) => convertToDisplayCurrency(v, currency);

  const series = React.useMemo(
    () =>
      getPortfolioSeries(period).map((p) => ({
        date: p.date,
        equity: conv(p.equity),
        benchmark: conv(p.benchmark),
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [period, currency],
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Portfolio Overview"
        description="Capital deployment, realized and unrealized P&L, asset allocation, sector exposure and concentration."
        badge={<StatusBadge label="Simulated Paper Portfolio" tone="brand" dot />}
      />

      {/* 5 Portfolio KPIs */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <MetricCard
          label="Portfolio Value"
          value={formatMoney(conv(PORTFOLIO_SUMMARY.totalValue), { currency, locale, decimals: 0 })}
          delta={formatPercent(PORTFOLIO_SUMMARY.totalReturnPct)}
          deltaTone="positive"
          icon={Briefcase}
        />
        <MetricCard
          label="Invested Capital"
          value={formatMoney(conv(PORTFOLIO_SUMMARY.investedCapital), {
            currency,
            locale,
            decimals: 0,
          })}
          sublabel={`${POSITIONS.length} open holdings`}
          icon={Coins}
        />
        <MetricCard
          label="Available Capital"
          value={formatMoney(conv(PORTFOLIO_SUMMARY.availableCapital), {
            currency,
            locale,
            decimals: 0,
          })}
          sublabel={formatPercent(
            PORTFOLIO_SUMMARY.availableCapital / PORTFOLIO_SUMMARY.totalValue,
            { signed: false, decimals: 1 },
          )}
          icon={Wallet}
        />
        <MetricCard
          label="Realized P&L"
          value={formatMoney(conv(PORTFOLIO_SUMMARY.realizedPnl), {
            currency,
            locale,
            decimals: 0,
            signed: true,
          })}
          delta="Closed trades (Sim)"
          deltaTone="positive"
          icon={PiggyBank}
        />
        <MetricCard
          label="Unrealized P&L"
          value={formatMoney(conv(PORTFOLIO_SUMMARY.unrealizedPnl), {
            currency,
            locale,
            decimals: 0,
            signed: true,
          })}
          delta={formatPercent(
            PORTFOLIO_SUMMARY.unrealizedPnl / PORTFOLIO_SUMMARY.investedCapital,
          )}
          deltaTone={PORTFOLIO_SUMMARY.unrealizedPnl >= 0 ? "positive" : "negative"}
          icon={TrendingUp}
        />
      </div>

      {/* Historical performance + Allocation */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Card className="border-border bg-card xl:col-span-7">
          <CardHeader className="flex flex-col gap-2 pb-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-sm font-semibold">Historical Performance</CardTitle>
              <CardDescription className="text-xs">
                Simulated net asset value vs NIFTY 50
              </CardDescription>
            </div>
            <div className="inline-flex rounded-md border border-border bg-surface-2 p-0.5">
              {CHART_PERIODS.filter((p) => p !== "1D").map((p) => (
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
          </CardHeader>
          <CardContent>
            <EquityCurveChart data={series} currency={currency} showBenchmark height={260} />
          </CardContent>
        </Card>

        <Card className="border-border bg-card xl:col-span-5">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Asset Allocation</CardTitle>
            <CardDescription className="text-xs">Distribution across asset classes &amp; cash</CardDescription>
          </CardHeader>
          <CardContent className="pt-2">
            <AllocationChart
              slices={ASSET_ALLOCATION.map((s) => ({ ...s, value: conv(s.value) }))}
              currency={currency}
            />
          </CardContent>
        </Card>
      </div>

      {/* Sector Exposure + Concentration */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="border-border bg-card lg:col-span-7">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Sector Exposure</CardTitle>
            <CardDescription className="text-xs">
              Share of invested market value by sector
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {SECTOR_EXPOSURE.map((sec) => (
              <div key={sec.key} className="space-y-1 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-foreground">{sec.label}</span>
                  <span className="text-muted-foreground num">
                    {formatPercent(sec.weight, { signed: false, decimals: 1 })} ·{" "}
                    {formatMoney(conv(sec.value), { currency, compact: true })}
                  </span>
                </div>
                <Progress value={sec.weight * 100} className="h-1.5 bg-surface-2" />
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="border-border bg-card lg:col-span-5">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Portfolio Concentration</CardTitle>
            <CardDescription className="text-xs">Top holdings weight &amp; HHI score</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-md border border-border/60 bg-surface-2/50 p-2.5">
                <div className="text-[10px] text-subtle uppercase">Top 3 Weight</div>
                <div className="mt-1 text-base font-semibold text-foreground num">
                  {formatPercent(PORTFOLIO_RISK_METRICS.top3Weight, { signed: false, decimals: 1 })}
                </div>
              </div>
              <div className="rounded-md border border-border/60 bg-surface-2/50 p-2.5">
                <div className="text-[10px] text-subtle uppercase">Top 5 Weight</div>
                <div className="mt-1 text-base font-semibold text-foreground num">
                  {formatPercent(PORTFOLIO_RISK_METRICS.top5Weight, { signed: false, decimals: 1 })}
                </div>
              </div>
              <div className="rounded-md border border-border/60 bg-surface-2/50 p-2.5">
                <div className="text-[10px] text-subtle uppercase">HHI Index</div>
                <div className="mt-1 text-base font-semibold text-foreground num">
                  {PORTFOLIO_RISK_METRICS.hhi.toFixed(3)}
                </div>
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <div className="eyebrow">Largest Positions</div>
              {POSITIONS.slice(0, 5).map((p) => (
                <div key={p.id} className="flex items-center justify-between">
                  <span className="font-medium text-foreground">{p.displaySymbol}</span>
                  <div className="flex items-center gap-3 num">
                    <span className="text-subtle">
                      {formatMoney(conv(p.marketValue), { currency, compact: true })}
                    </span>
                    <span className="w-12 text-right font-semibold text-primary">
                      {formatPercent(p.weight, { signed: false, decimals: 1 })}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Holdings summary */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-foreground">Holdings Breakdown</h2>
          <Link
            href="/positions"
            className="inline-flex items-center gap-0.5 text-xs font-medium text-primary hover:underline"
          >
            Full Positions Table
            <ArrowUpRight className="size-3.5" />
          </Link>
        </div>
        <PositionsTable positions={POSITIONS} />
      </div>
    </div>
  );
}
