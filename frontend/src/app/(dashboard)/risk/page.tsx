"use client";

import * as React from "react";
import { RefreshCw, ShieldAlert } from "lucide-react";

import { CorrelationHeatmap } from "@/components/charts/correlation-heatmap";
import { PageHeader } from "@/components/layout/page-header";
import { useQuantEdge } from "@/components/providers/quantedge-store";
import { MetricCard } from "@/components/shared/metric-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { quantEdgeApi, type BackendRiskAnalytics, type PaperAccountSnapshot } from "@/lib/api-client";
import { formatMoney, formatPercent, formatRatio } from "@/lib/format";

export default function RiskAnalyticsPage() {
  const { activeWorkspace, activeUserId } = useQuantEdge();
  const [risk, setRisk] = React.useState<BackendRiskAnalytics | null>(null);
  const [account, setAccount] = React.useState<PaperAccountSnapshot | null>(null);
  const [offline, setOffline] = React.useState(false);

  const loadData = React.useCallback(async () => {
    try {
      const [riskRes, acctRes] = await Promise.all([
        quantEdgeApi.getRiskAnalytics(),
        quantEdgeApi.getPaperAccount(),
      ]);
      setRisk(riskRes);
      setAccount(acctRes);
      setOffline(false);
    } catch {
      setOffline(true);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    Promise.all([quantEdgeApi.getRiskAnalytics(), quantEdgeApi.getPaperAccount()])
      .then(([riskRes, acctRes]) => {
        if (!active) return;
        setRisk(riskRes);
        setAccount(acctRes);
        setOffline(false);
      })
      .catch(() => {
        if (active) setOffline(true);
      });
    return () => {
      active = false;
    };
  }, [activeWorkspace.id, activeUserId]);

  const limits = risk?.risk_limits ?? account?.risk_limits;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Risk Analytics"
        description={`Live portfolio risk engine for ${risk?.account_id ?? activeWorkspace.name}: historical volatility, VaR/CVaR, drawdown, correlation matrix and pre-trade limits.`}
        badge={
          <StatusBadge
            label={
              offline
                ? "Backend Offline"
                : limits?.kill_switch_active
                  ? "KILL SWITCH ACTIVE"
                  : `${risk?.account_id ?? "SIMULATED"} · Live Risk Model`
            }
            tone={offline || limits?.kill_switch_active ? "negative" : "warning"}
            dot
          />
        }
        actions={
          <Button variant="outline" size="sm" onClick={() => void loadData()}>
            <RefreshCw className="size-3.5" />
            Refresh
          </Button>
        }
      />

      {/* 8 live risk KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <MetricCard
          label="Annualized Volatility"
          value={formatPercent(risk?.annualized_volatility ?? 0, { signed: false })}
          sublabel="Portfolio weighted"
        />
        <MetricCard
          label="Maximum Drawdown"
          value={formatPercent(risk?.max_drawdown ?? 0)}
          delta={`Current ${formatPercent(account?.drawdown_pct ?? 0)}`}
          deltaTone={(risk?.max_drawdown ?? 0) < 0 ? "negative" : "neutral"}
        />
        <MetricCard
          label="Sharpe Ratio"
          value={formatRatio(risk?.sharpe_ratio ?? 0)}
          sublabel="Rf = 6.5% (India)"
        />
        <MetricCard
          label="Portfolio Exposure"
          value={formatPercent(risk?.exposure_pct ?? 0, { signed: false, decimals: 1 })}
          sublabel={`Limit ${formatPercent(limits?.max_portfolio_exposure_pct ?? 0.7, { signed: false, decimals: 0 })}`}
        />
        <MetricCard
          label="Daily VaR (95%)"
          value={formatPercent(-(risk?.daily_var_95_pct ?? 0))}
          sublabel={formatMoney(risk?.daily_var_95_inr ?? 0, { compact: true })}
          icon={ShieldAlert}
        />
        <MetricCard
          label="Daily CVaR / ES (95%)"
          value={formatPercent(-(risk?.daily_cvar_95_pct ?? 0))}
          sublabel={formatMoney(risk?.daily_cvar_95_inr ?? 0, { compact: true })}
        />
        <MetricCard
          label="Top-3 Concentration"
          value={formatPercent(risk?.top3_weight_pct ?? 0, { signed: false, decimals: 1 })}
          sublabel={`HHI ${(risk?.concentration_hhi ?? 0).toFixed(3)}`}
        />
        <MetricCard
          label="Daily Loss Limit"
          value={formatMoney(limits?.daily_loss_limit_inr ?? 10_000, { decimals: 0 })}
          sublabel={`Risk/trade ${formatPercent(limits?.risk_per_trade_pct ?? 0.005, { signed: false, decimals: 2 })}`}
        />
      </div>

      {/* Correlation Matrix + Asset Concentration */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Card className="border-border bg-card xl:col-span-7">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Cross-Asset Correlation Matrix</CardTitle>
            <CardDescription className="text-xs">
              Pairwise daily return correlations from backend historical dataset (SIMULATED)
            </CardDescription>
          </CardHeader>
          <CardContent>
            {risk && risk.correlation.symbols.length >= 2 ? (
              <CorrelationHeatmap
                symbols={risk.correlation.symbols}
                matrix={risk.correlation.matrix}
              />
            ) : (
              <div className="py-12 text-center text-xs text-muted-foreground">
                Correlation matrix unavailable (check backend connection).
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-border bg-card xl:col-span-5">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Asset Concentration &amp; Guardrails</CardTitle>
            <CardDescription className="text-xs">
              Live position weights vs 15% single-name soft cap
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            {(risk?.positions_concentration ?? []).length === 0 ? (
              <div className="rounded-md border border-border/60 bg-surface-2/40 p-3 text-muted-foreground">
                Flat portfolio — no active single-name concentration risk.
              </div>
            ) : (
              <div className="space-y-3">
                {(risk?.positions_concentration ?? []).slice(0, 7).map((item) => {
                  const nearCap = item.weight_pct >= 0.12;
                  return (
                    <div key={item.symbol} className="space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-foreground">{item.symbol}</span>
                        <div className="flex items-center gap-2 num">
                          <span className={nearCap ? "font-semibold text-warning" : "text-foreground"}>
                            {formatPercent(item.weight_pct, { signed: false, decimals: 1 })}
                          </span>
                          <span className="text-[10px] text-subtle">/ 15% cap</span>
                        </div>
                      </div>
                      <Progress
                        value={Math.min(100, (item.weight_pct / 0.15) * 100)}
                        className="h-1.5 bg-surface-2"
                      />
                    </div>
                  );
                })}
              </div>
            )}

            <div className="space-y-2 rounded-md border border-border/60 bg-surface-2/40 p-3">
              <div className="eyebrow">Active Pre-Trade Controls</div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Emergency Kill Switch</span>
                <span className={limits?.kill_switch_active ? "font-semibold text-negative" : "font-semibold text-positive"}>
                  {limits?.kill_switch_active ? "ACTIVE (HALTED)" : "ARMED / NORMAL"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Max Open Positions</span>
                <span className="num text-foreground">
                  {account?.open_positions_count ?? 0} / {limits?.max_open_positions ?? 10}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Max Portfolio Exposure</span>
                <span className="num text-foreground">
                  {formatPercent(limits?.max_portfolio_exposure_pct ?? 0.7, { signed: false, decimals: 0 })}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Daily Loss Threshold</span>
                <span className="num text-foreground">
                  {formatMoney(limits?.daily_loss_limit_inr ?? 10_000, { decimals: 0 })}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Portfolio Stress-Test Scenarios */}
      {(risk?.stress_tests ?? []).length > 0 && (
        <Card className="border-border bg-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Portfolio Stress-Test Scenarios</CardTitle>
            <CardDescription className="text-xs">
              Instant mark-to-market shock simulation across current open positions (INR)
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
            {(risk?.stress_tests ?? []).map((st) => {
              const isNeg = st.pnl_impact_inr < 0;
              return (
                <div
                  key={st.scenario}
                  className="space-y-1 rounded-md border border-border/70 bg-surface-2/40 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-foreground">{st.scenario}</span>
                    <StatusBadge
                      label={formatPercent(st.shock_pct, { decimals: 0 })}
                      tone={isNeg ? "negative" : "positive"}
                    />
                  </div>
                  <div className={`text-sm font-semibold num ${isNeg ? "text-negative" : "text-positive"}`}>
                    {formatMoney(st.pnl_impact_inr, { decimals: 0, signed: true })}
                  </div>
                  <div className="text-[11px] text-subtle num">
                    Post-shock equity: {formatMoney(st.post_shock_equity_inr, { decimals: 0 })} · DD{" "}
                    {formatPercent(st.post_shock_drawdown_pct, { decimals: 2 })}
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
