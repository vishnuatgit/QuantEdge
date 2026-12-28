"use client";

import * as React from "react";
import { ShieldAlert } from "lucide-react";

import { CorrelationHeatmap } from "@/components/charts/correlation-heatmap";
import { DrawdownChart } from "@/components/charts/drawdown-chart";
import { PageHeader } from "@/components/layout/page-header";
import { MetricCard } from "@/components/shared/metric-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { POSITIONS } from "@/data/portfolio";
import {
  CORRELATION_MATRIX,
  PORTFOLIO_DRAWDOWN_CURVE,
  PORTFOLIO_RISK_METRICS,
  RISK_CONTRIBUTIONS,
} from "@/data/risk";
import { formatMoney, formatPercent, formatRatio } from "@/lib/format";

export default function RiskAnalyticsPage() {
  const r = PORTFOLIO_RISK_METRICS;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Risk Analytics"
        description="Portfolio volatility, tail risk (VaR / CVaR), beta, underwater drawdown, correlation matrix and risk contribution."
        badge={<StatusBadge label="Simulated Risk Model" tone="warning" dot />}
      />

      {/* 8 core risk KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <MetricCard
          label="Portfolio Volatility"
          value={formatPercent(r.volatility, { signed: false })}
          sublabel={`NIFTY 50: ${formatPercent(r.benchmarkVolatility, { signed: false })}`}
        />
        <MetricCard
          label="Maximum Drawdown"
          value={formatPercent(r.maxDrawdown)}
          delta={`Current ${formatPercent(r.currentDrawdown)}`}
          deltaTone="negative"
        />
        <MetricCard
          label="Sharpe Ratio"
          value={formatRatio(r.sharpe)}
          sublabel="Rf = 6.5% (demo)"
        />
        <MetricCard
          label="Sortino Ratio"
          value={formatRatio(r.sortino)}
          sublabel="Downside deviation"
        />
        <MetricCard
          label="Daily VaR (95%)"
          value={formatPercent(-r.var95)}
          sublabel={formatMoney(r.var95Inr, { compact: true })}
          icon={ShieldAlert}
        />
        <MetricCard
          label="Daily CVaR / ES (95%)"
          value={formatPercent(-r.cvar95)}
          sublabel={formatMoney(r.cvar95Inr, { compact: true })}
        />
        <MetricCard
          label="Portfolio Beta"
          value={formatRatio(r.beta)}
          sublabel="vs NIFTY 50"
        />
        <MetricCard
          label="Top-5 Concentration"
          value={formatPercent(r.top5Weight, { signed: false, decimals: 1 })}
          sublabel={`HHI ${r.hhi.toFixed(3)}`}
        />
      </div>

      {/* Drawdown + Correlation Matrix */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Card className="border-border bg-card xl:col-span-5">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Portfolio Drawdown Profile</CardTitle>
            <CardDescription className="text-xs">
              Historical underwater equity curve since inception (simulated)
            </CardDescription>
          </CardHeader>
          <CardContent>
            <DrawdownChart data={PORTFOLIO_DRAWDOWN_CURVE} height={260} />
          </CardContent>
        </Card>

        <Card className="border-border bg-card xl:col-span-7">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Cross-Asset Correlation Matrix</CardTitle>
            <CardDescription className="text-xs">
              Pairwise daily return correlations across core portfolio instruments (demo series)
            </CardDescription>
          </CardHeader>
          <CardContent>
            <CorrelationHeatmap
              symbols={CORRELATION_MATRIX.symbols}
              matrix={CORRELATION_MATRIX.matrix}
            />
          </CardContent>
        </Card>
      </div>

      {/* Risk Contribution + Asset Concentration */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="border-border bg-card lg:col-span-7">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Marginal Risk Contribution</CardTitle>
            <CardDescription className="text-xs">
              Approximate volatility-weighted share of total portfolio risk
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {RISK_CONTRIBUTIONS.slice(0, 8).map((item) => (
              <div key={item.symbol} className="space-y-1 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-foreground">{item.displaySymbol}</span>
                    <span className="text-[11px] text-subtle">{item.sector}</span>
                  </div>
                  <div className="flex items-center gap-4 num">
                    <span className="text-subtle">
                      Vol {formatPercent(item.volatility, { signed: false, decimals: 1 })}
                    </span>
                    <span className="w-14 text-right font-semibold text-warning">
                      {formatPercent(item.riskContribution, { signed: false, decimals: 1 })}
                    </span>
                  </div>
                </div>
                <Progress value={item.riskContribution * 100} className="h-1.5 bg-surface-2" />
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="border-border bg-card lg:col-span-5">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Asset Concentration &amp; Tail Limits</CardTitle>
            <CardDescription className="text-xs">
              Capital weights vs institutional single-name soft caps (15%)
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            {POSITIONS.slice(0, 7).map((p) => {
              const nearCap = p.weight >= 0.12;
              return (
                <div key={p.id} className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-foreground">{p.displaySymbol}</span>
                    <div className="flex items-center gap-2 num">
                      <span className={nearCap ? "font-semibold text-warning" : "text-foreground"}>
                        {formatPercent(p.weight, { signed: false, decimals: 1 })}
                      </span>
                      <span className="text-[10px] text-subtle">/ 15% cap</span>
                    </div>
                  </div>
                  <Progress
                    value={Math.min(100, (p.weight / 0.15) * 100)}
                    className="h-1.5 bg-surface-2"
                  />
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
