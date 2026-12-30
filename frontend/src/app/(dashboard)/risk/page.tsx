"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, RefreshCw, ShieldAlert } from "lucide-react";
import { toast } from "sonner";

import { CorrelationHeatmap } from "@/components/charts/correlation-heatmap";
import { PageHeader } from "@/components/layout/page-header";
import { useQuantEdge } from "@/components/providers/quantedge-store";
import { MetricCard } from "@/components/shared/metric-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { quantEdgeApi, type BackendRiskAnalytics, type PaperAccountSnapshot } from "@/lib/api-client";
import { formatMoney, formatPercent, formatRatio } from "@/lib/format";

const RISK_PRESETS = [
  {
    id: "conservative",
    label: "Conservative Beginner",
    riskPerTradePct: "0.25",
    dailyLossLimit: "5000",
    maxPositions: "5",
    maxExposurePct: "40",
    summary: "0.25% risk · ₹5k/day · 5 pos · 40% exp",
  },
  {
    id: "balanced",
    label: "Balanced Systematic",
    riskPerTradePct: "0.50",
    dailyLossLimit: "10000",
    maxPositions: "10",
    maxExposurePct: "70",
    summary: "0.50% risk · ₹10k/day · 10 pos · 70% exp",
  },
  {
    id: "active",
    label: "Active Quant",
    riskPerTradePct: "1.00",
    dailyLossLimit: "25000",
    maxPositions: "15",
    maxExposurePct: "85",
    summary: "1.00% risk · ₹25k/day · 15 pos · 85% exp",
  },
] as const;

export default function RiskAnalyticsPage() {
  const { activeWorkspace, activeUserId } = useQuantEdge();
  const [risk, setRisk] = React.useState<BackendRiskAnalytics | null>(null);
  const [account, setAccount] = React.useState<PaperAccountSnapshot | null>(null);
  const [offline, setOffline] = React.useState(false);

  const [riskPerTradePctInput, setRiskPerTradePctInput] = React.useState("0.50");
  const [dailyLossLimitInput, setDailyLossLimitInput] = React.useState("10000");
  const [maxPositionsInput, setMaxPositionsInput] = React.useState("10");
  const [maxExposurePctInput, setMaxExposurePctInput] = React.useState("70");
  const [savingLimits, setSavingLimits] = React.useState(false);
  const [confirmKillOpen, setConfirmKillOpen] = React.useState(false);

  const syncFormFromLimits = React.useCallback((lim?: PaperAccountSnapshot["risk_limits"]) => {
    if (!lim) return;
    setRiskPerTradePctInput((lim.risk_per_trade_pct * 100).toFixed(2));
    setDailyLossLimitInput(String(Math.round(lim.daily_loss_limit_inr)));
    setMaxPositionsInput(String(lim.max_open_positions));
    setMaxExposurePctInput(String(Math.round(lim.max_portfolio_exposure_pct * 100)));
  }, []);

  const loadData = React.useCallback(async () => {
    try {
      const [riskRes, acctRes] = await Promise.all([
        quantEdgeApi.getRiskAnalytics(),
        quantEdgeApi.getPaperAccount(),
      ]);
      setRisk(riskRes);
      setAccount(acctRes);
      syncFormFromLimits(riskRes.risk_limits ?? acctRes.risk_limits);
      setOffline(false);
    } catch {
      setOffline(true);
    }
  }, [syncFormFromLimits]);

  React.useEffect(() => {
    let active = true;
    Promise.all([quantEdgeApi.getRiskAnalytics(), quantEdgeApi.getPaperAccount()])
      .then(([riskRes, acctRes]) => {
        if (!active) return;
        setRisk(riskRes);
        setAccount(acctRes);
        syncFormFromLimits(riskRes.risk_limits ?? acctRes.risk_limits);
        setOffline(false);
      })
      .catch(() => {
        if (active) setOffline(true);
      });
    return () => {
      active = false;
    };
  }, [activeWorkspace.id, activeUserId, syncFormFromLimits]);

  const limits = risk?.risk_limits ?? account?.risk_limits;

  const handleSaveGuardrails = async (e: React.FormEvent) => {
    e.preventDefault();
    const rpt = Number(riskPerTradePctInput);
    const dll = Number(dailyLossLimitInput);
    const maxPos = Math.round(Number(maxPositionsInput));
    const maxExp = Number(maxExposurePctInput);

    if (!(rpt >= 0.1 && rpt <= 5)) {
      toast.error("Risk per trade must be between 0.1% and 5%.");
      return;
    }
    if (!(dll >= 1000)) {
      toast.error("Daily loss limit must be at least ₹1,000.");
      return;
    }
    if (!(maxPos >= 1 && maxPos <= 50)) {
      toast.error("Max open positions must be between 1 and 50.");
      return;
    }
    if (!(maxExp >= 10 && maxExp <= 100)) {
      toast.error("Max portfolio exposure must be between 10% and 100%.");
      return;
    }

    setSavingLimits(true);
    try {
      await quantEdgeApi.updateRiskConfig({
        risk_per_trade_pct: Number((rpt / 100).toFixed(4)),
        daily_loss_limit_inr: dll,
        max_open_positions: maxPos,
        max_portfolio_exposure_pct: Number((maxExp / 100).toFixed(4)),
      });
      toast.success("Risk guardrails updated and logged in Audit Trail.");
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save risk guardrails");
    } finally {
      setSavingLimits(false);
    }
  };

  const toggleKillSwitch = async () => {
    const next = !limits?.kill_switch_active;
    setSavingLimits(true);
    try {
      await quantEdgeApi.updateRiskConfig({ kill_switch_active: next });
      setConfirmKillOpen(false);
      toast[next ? "error" : "success"](
        next ? "EMERGENCY KILL SWITCH ACTIVATED" : "Kill Switch released — paper trading resumed",
      );
      await loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to toggle Kill Switch");
    } finally {
      setSavingLimits(false);
    }
  };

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
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link href="/portfolio">
                Portfolio
                <ArrowUpRight className="size-3.5" />
              </Link>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <Link href="/execution">
                Execution Center
                <ArrowUpRight className="size-3.5" />
              </Link>
            </Button>
            <Button variant="outline" size="sm" onClick={() => void loadData()}>
              <RefreshCw className="size-3.5" />
              Refresh
            </Button>
          </div>
        }
      />

      {/* 8 live risk KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <MetricCard
          label="Annualized Volatility"
          value={formatPercent(risk?.annualized_volatility ?? 0, { signed: false })}
          sublabel="Portfolio weighted"
          helpText="How much your portfolio swings up and down over a year. Lower means a steadier ride."
        />
        <MetricCard
          label="Maximum Drawdown"
          value={formatPercent(risk?.max_drawdown ?? 0)}
          delta={`Current ${formatPercent(account?.drawdown_pct ?? 0)}`}
          deltaTone={(risk?.max_drawdown ?? 0) < 0 ? "negative" : "neutral"}
          href="/performance"
          helpText="Largest peak-to-bottom drop in portfolio value. Shows your worst historical dip."
        />
        <MetricCard
          label="Sharpe Ratio"
          value={formatRatio(risk?.sharpe_ratio ?? 0)}
          sublabel="Rf = 6.5% (India)"
          href="/performance"
          helpText="Return earned per unit of risk above India's 6.5% risk-free rate. Above 1.0 is generally solid."
        />
        <MetricCard
          label="Portfolio Exposure"
          value={formatPercent(risk?.exposure_pct ?? 0, { signed: false, decimals: 1 })}
          sublabel={`Limit ${formatPercent(limits?.max_portfolio_exposure_pct ?? 0.7, { signed: false, decimals: 0 })}`}
          href="/portfolio"
          helpText="Share of your ₹10L account currently invested in open stock positions vs. kept in safe cash."
        />
        <MetricCard
          label="Daily VaR (95%)"
          value={formatPercent(-(risk?.daily_var_95_pct ?? 0))}
          sublabel={formatMoney(risk?.daily_var_95_inr ?? 0, { compact: true })}
          icon={ShieldAlert}
          helpText="Value at Risk: your estimated maximum 1-day loss on 95% of normal trading days."
        />
        <MetricCard
          label="Daily CVaR / ES (95%)"
          value={formatPercent(-(risk?.daily_cvar_95_pct ?? 0))}
          sublabel={formatMoney(risk?.daily_cvar_95_inr ?? 0, { compact: true })}
          helpText="Expected Shortfall: average loss if a bad day actually exceeds the 95% VaR threshold."
        />
        <MetricCard
          label="Top-3 Concentration"
          value={formatPercent(risk?.top3_weight_pct ?? 0, { signed: false, decimals: 1 })}
          sublabel={`HHI ${(risk?.concentration_hhi ?? 0).toFixed(3)}`}
          href="/positions"
          helpText="Percentage of your portfolio sitting in your 3 biggest holdings. Lower means better diversification."
        />
        <MetricCard
          label="Daily Loss Limit"
          value={formatMoney(limits?.daily_loss_limit_inr ?? 10_000, { decimals: 0 })}
          sublabel={`Risk/trade ${formatPercent(limits?.risk_per_trade_pct ?? 0.005, { signed: false, decimals: 2 })}`}
          href="/execution"
          helpText="Automatic safety brake: blocks new paper orders for the day if losses hit this ₹ limit."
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
                        <Link
                          href={`/markets?symbol=${encodeURIComponent(item.symbol)}`}
                          className="font-medium text-foreground transition-colors hover:text-primary hover:underline"
                        >
                          {item.symbol}
                        </Link>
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

            <form onSubmit={handleSaveGuardrails} className="space-y-3 rounded-md border border-border/60 bg-surface-2/40 p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="eyebrow">Pre-Trade Risk Guardrails &amp; Presets</div>
                <span className={limits?.kill_switch_active ? "text-[10px] font-semibold text-negative" : "text-[10px] font-semibold text-positive"}>
                  {limits?.kill_switch_active ? "HALTED" : "ARMED"}
                </span>
              </div>

              <div role="group" aria-label="Risk guardrail presets" className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                {RISK_PRESETS.map((preset) => {
                  const isActive =
                    Number(riskPerTradePctInput) === Number(preset.riskPerTradePct) &&
                    Number(dailyLossLimitInput) === Number(preset.dailyLossLimit) &&
                    Number(maxPositionsInput) === Number(preset.maxPositions) &&
                    Number(maxExposurePctInput) === Number(preset.maxExposurePct);
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => {
                        setRiskPerTradePctInput(preset.riskPerTradePct);
                        setDailyLossLimitInput(preset.dailyLossLimit);
                        setMaxPositionsInput(preset.maxPositions);
                        setMaxExposurePctInput(preset.maxExposurePct);
                        toast.info(`Loaded "${preset.label}" preset — click Save Guardrails to apply`);
                      }}
                      className={
                        isActive
                          ? "rounded-md border border-primary/60 bg-primary/15 px-2 py-1.5 text-left transition-colors"
                          : "rounded-md border border-border bg-surface-2 px-2 py-1.5 text-left transition-colors hover:border-primary/40"
                      }
                    >
                      <div className="text-[11px] font-semibold text-foreground">{preset.label}</div>
                      <div className="text-[10px] text-subtle num">{preset.summary}</div>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <Label htmlFor="risk-per-trade-pct" className="text-[11px] text-muted-foreground">
                    Risk / Trade (%)
                  </Label>
                  <Input
                    id="risk-per-trade-pct"
                    type="number"
                    step="0.05"
                    min={0.1}
                    max={5}
                    value={riskPerTradePctInput}
                    onChange={(e) => setRiskPerTradePctInput(e.target.value)}
                    className="h-8 bg-surface-2 text-xs num"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="risk-daily-loss-inr" className="text-[11px] text-muted-foreground">
                    Daily Loss Limit (₹)
                  </Label>
                  <Input
                    id="risk-daily-loss-inr"
                    type="number"
                    step="500"
                    min={1000}
                    value={dailyLossLimitInput}
                    onChange={(e) => setDailyLossLimitInput(e.target.value)}
                    className="h-8 bg-surface-2 text-xs num"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="risk-max-positions" className="text-[11px] text-muted-foreground">
                    Max Open Positions
                  </Label>
                  <Input
                    id="risk-max-positions"
                    type="number"
                    step="1"
                    min={1}
                    max={50}
                    value={maxPositionsInput}
                    onChange={(e) => setMaxPositionsInput(e.target.value)}
                    className="h-8 bg-surface-2 text-xs num"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="risk-max-exposure-pct" className="text-[11px] text-muted-foreground">
                    Max Exposure (%)
                  </Label>
                  <Input
                    id="risk-max-exposure-pct"
                    type="number"
                    step="1"
                    min={10}
                    max={100}
                    value={maxExposurePctInput}
                    onChange={(e) => setMaxExposurePctInput(e.target.value)}
                    className="h-8 bg-surface-2 text-xs num"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Button type="submit" size="sm" className="flex-1" disabled={savingLimits || offline}>
                  {savingLimits ? "Saving..." : "Save Guardrails"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={limits?.kill_switch_active ? "default" : "destructive"}
                  disabled={savingLimits || offline}
                  onClick={() => {
                    if (!limits?.kill_switch_active) {
                      setConfirmKillOpen(true);
                    } else {
                      void toggleKillSwitch();
                    }
                  }}
                >
                  <ShieldAlert className="size-3.5" />
                  {limits?.kill_switch_active ? "Release Kill Switch" : "Activate Kill Switch"}
                </Button>
              </div>
            </form>

            <Dialog open={confirmKillOpen} onOpenChange={setConfirmKillOpen}>
              <DialogContent className="border-border bg-surface sm:max-w-md">
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2 text-base text-negative">
                    <ShieldAlert className="size-4" />
                    Activate Emergency Kill Switch?
                  </DialogTitle>
                  <DialogDescription className="text-xs">
                    This immediately halts all new simulated paper orders and strategy evaluations for{" "}
                    <code className="text-foreground">{risk?.account_id ?? activeWorkspace.id}</code>{" "}
                    until manually released. Logged in Audit Logs &amp; Notifications.
                  </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                  <Button variant="outline" size="sm" onClick={() => setConfirmKillOpen(false)}>
                    Cancel
                  </Button>
                  <Button variant="destructive" size="sm" onClick={() => void toggleKillSwitch()} disabled={savingLimits}>
                    Activate Kill Switch
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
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
