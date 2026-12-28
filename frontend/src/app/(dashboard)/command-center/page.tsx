"use client";

import * as React from "react";
import Link from "next/link";
import {
  Activity,
  ArrowUpRight,
  Briefcase,
  CheckCircle2,
  FlaskConical,
  Layers,
  Play,
  RefreshCw,
  ShieldAlert,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";

import { EquityCurveChart } from "@/components/charts/equity-curve-chart";
import { useQuantEdge } from "@/components/providers/quantedge-store";
import { MetricCard } from "@/components/shared/metric-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DEMO_AS_OF_LABEL } from "@/constants/app";
import { getInstrument } from "@/data/market";
import {
  quantEdgeApi,
  type BackendExperimentSummary,
  type PaperAccountSnapshot,
} from "@/lib/api-client";
import { formatMoney, formatPercent, formatPrice, formatRatio } from "@/lib/format";
import { cn } from "@/lib/utils";

const INDIAN_BENCHMARKS = ["NIFTY50", "BANKNIFTY", "SENSEX", "INDIAVIX", "RELIANCE", "HDFCBANK"];

type SimMode = "macd_portfolio" | "ensemble";

export default function CommandCenterPage() {
  const { activeWorkspace, settings, watchlists, strategies } = useQuantEdge();

  const [account, setAccount] = React.useState<PaperAccountSnapshot | null>(null);
  const [experiments, setExperiments] = React.useState<BackendExperimentSummary[]>([]);
  const [simMode, setSimMode] = React.useState<SimMode>("macd_portfolio");
  const [simCurve, setSimCurve] = React.useState<{ date: string; equity: number; benchmark: number }[]>([]);
  const [simMetrics, setSimMetrics] = React.useState<Record<string, number> | null>(null);
  const [simLoading, setSimLoading] = React.useState(false);
  const [backendOnline, setBackendOnline] = React.useState<boolean | null>(null);

  const runSimulation = React.useCallback(async (mode: SimMode) => {
    setSimMode(mode);
    setSimLoading(true);
    try {
      if (mode === "macd_portfolio") {
        const res = await quantEdgeApi.runPortfolioBacktest({
          strategy_key: "macd_momentum",
          start_date: "2026-06-28",
          end_date: "2026-12-28",
          initial_capital: 1_000_000,
          max_open_positions: 5,
          max_exposure_pct: 0.7,
        });
        setSimCurve(res.equity_curve);
        setSimMetrics(res.metrics);
      } else {
        const res = await quantEdgeApi.runEnsemble({
          start_date: "2026-06-28",
          end_date: "2026-12-28",
          initial_capital: 1_000_000,
        });
        setSimCurve(res.equity_curve);
        setSimMetrics(res.metrics);
      }
      setBackendOnline(true);
    } catch {
      setBackendOnline(false);
    } finally {
      setSimLoading(false);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    Promise.all([
      quantEdgeApi.getPaperAccount(),
      quantEdgeApi.listExperiments(),
      quantEdgeApi.runPortfolioBacktest({
        strategy_key: "macd_momentum",
        start_date: "2026-06-28",
        end_date: "2026-12-28",
        initial_capital: 1_000_000,
        max_open_positions: 5,
        max_exposure_pct: 0.7,
      }),
    ])
      .then(([acct, exps, pbt]) => {
        if (!active) return;
        setAccount(acct);
        setExperiments(exps.experiments.slice(0, 5));
        setSimCurve(pbt.equity_curve);
        setSimMetrics(pbt.metrics);
        setBackendOnline(true);
      })
      .catch(() => {
        if (active) setBackendOnline(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const primaryWatchlist = watchlists[0];
  const simFinal = simMetrics?.final_equity ?? 1_000_000;
  const simPnl = simFinal - 1_000_000;
  const simRet = simMetrics?.total_return ?? 0;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-border/70 pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
              Command Center
            </h1>
            <StatusBadge
              label={
                backendOnline === true
                  ? "Live Backend · ₹10L Paper Account"
                  : backendOnline === false
                    ? "Backend Offline"
                    : "Connecting..."
              }
              tone={backendOnline ? "positive" : "warning"}
              dot
            />
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {DEMO_AS_OF_LABEL} · NSE &amp; BSE India · Workspace:{" "}
            <span className="font-medium text-foreground">{activeWorkspace.name}</span> · Timezone:
            Asia/Kolkata
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link href="/execution">
              <Layers className="size-3.5" />
              Place Paper Order
            </Link>
          </Button>
          <Button size="sm" asChild>
            <Link href="/backtesting">
              <FlaskConical className="size-3.5" />
              Backtesting Studio
            </Link>
          </Button>
        </div>
      </div>

      {/* Section 1: Live ₹10,00,000 Paper Account KPIs */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="eyebrow">Live Paper Account (QE-PAPER-INR-001)</span>
            <span className="h-px w-8 bg-border" />
            <span className="text-[11px] text-subtle">Real-time ledger state · INR</span>
          </div>
          <Link href="/execution" className="text-[11px] font-medium text-primary hover:underline">
            Manage Account &amp; Reset →
          </Link>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
        <MetricCard
          label="Paper Account Equity"
          value={formatMoney(account?.total_equity ?? 1_000_000, { decimals: 2 })}
          delta={account ? formatPercent(account.total_return_pct) : "₹10,00,000 initial"}
          deltaTone={(account?.total_return_pct ?? 0) >= 0 ? "positive" : "negative"}
          sublabel="INR · Simulated"
          icon={Briefcase}
        />
        <MetricCard
          label="Available Cash"
          value={formatMoney(account?.available_cash ?? 1_000_000, { decimals: 2 })}
          delta={`${formatPercent(1 - (account?.exposure_pct ?? 0), { signed: false, decimals: 1 })} cash`}
          sublabel="Max exposure 70%"
          icon={Wallet}
        />
        <MetricCard
          label="Net P&L (After Costs)"
          value={formatMoney(account?.net_pnl ?? 0, { decimals: 2, signed: true })}
          delta={`Costs: ${formatMoney(account?.total_trading_costs ?? 0)}`}
          deltaTone={(account?.net_pnl ?? 0) >= 0 ? "positive" : "negative"}
          sublabel="STT + GST + Stamp"
          icon={TrendingUp}
        />
        <MetricCard
          label="Open Positions"
          value={`${account?.open_positions_count ?? 0} / ${account?.risk_limits.max_open_positions ?? 10}`}
          delta={account?.reconciliation.reconciled ? "Ledger Reconciled" : "Paper Ledger"}
          deltaTone="positive"
          sublabel={`${account?.reconciliation.ledger_entries_count ?? 1} entries`}
          icon={Activity}
        />
        <MetricCard
          label="Daily Risk Budget"
          value={formatMoney(account?.risk_limits.daily_loss_limit_inr ?? 10000, { decimals: 0 })}
          delta={account?.risk_limits.kill_switch_active ? "KILL SWITCH ON" : "0.5% / trade"}
          deltaTone={account?.risk_limits.kill_switch_active ? "negative" : "neutral"}
          sublabel="Remaining today"
          icon={ShieldAlert}
        />
        <MetricCard
          label="Active Strategies"
          value={`${strategies.filter((s) => s.status === "active").length} / ${strategies.length}`}
          delta="5 operational engines"
          deltaTone="positive"
          sublabel="Zero look-ahead"
          icon={CheckCircle2}
        />
        </div>
      </section>

      {/* Section 2: Historical Research Simulation (Separate from Live Paper Account) */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="eyebrow">Historical Research Simulation</span>
            <span className="h-px w-8 bg-border" />
            <span className="text-[11px] text-subtle">Chronological 6M backtest · SAMPLE_DATASET</span>
          </div>
          <Link href="/optimizer" className="text-[11px] font-medium text-primary hover:underline">
            Walk-Forward Optimizer →
          </Link>
        </div>
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Card className="border-border bg-card xl:col-span-8">
          <CardHeader className="flex flex-col gap-3 pb-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="text-sm font-semibold">
                  6-Month ₹10,00,000 Systematic Portfolio Simulation
                </CardTitle>
                {simMetrics && (
                  <StatusBadge
                    label={`${formatPercent(simRet)} (${formatMoney(simPnl, { decimals: 0, signed: true })})`}
                    tone={simPnl >= 0 ? "positive" : "negative"}
                    className="num"
                  />
                )}
              </div>
              <CardDescription className="text-xs">
                Computed live by Python event-driven engine (15 NSE equities, next-bar-open fills,
                Indian statutory costs, SAMPLE_DATASET)
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="inline-flex rounded-md border border-border bg-surface-2 p-0.5">
                <button
                  type="button"
                  onClick={() => void runSimulation("macd_portfolio")}
                  className={cn(
                    "rounded px-2.5 py-1 text-[11px] font-medium transition-colors",
                    simMode === "macd_portfolio"
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  MACD Momentum
                </button>
                <button
                  type="button"
                  onClick={() => void runSimulation("ensemble")}
                  className={cn(
                    "rounded px-2.5 py-1 text-[11px] font-medium transition-colors",
                    simMode === "ensemble"
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  3-Strategy Ensemble
                </button>
              </div>
              <Button
                variant="outline"
                size="xs"
                disabled={simLoading}
                onClick={() => {
                  void runSimulation(simMode);
                  toast.info("Recomputed 6-month ₹10L portfolio simulation");
                }}
              >
                {simLoading ? <RefreshCw className="size-3 animate-spin" /> : <Play className="size-3" />}
                Run
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {simCurve.length > 0 ? (
              <EquityCurveChart data={simCurve} currency="INR" showBenchmark height={290} />
            ) : (
              <div className="flex h-[290px] items-center justify-center rounded-md border border-dashed border-border text-xs text-subtle">
                {backendOnline === false
                  ? "Start the FastAPI backend on port 8000 to run the live 6-month ₹10L simulation."
                  : "Computing 6-month ₹10,00,000 portfolio equity curve..."}
              </div>
            )}
            {simMetrics && (
              <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                <div className="rounded border border-border/60 bg-surface-2/40 px-2.5 py-1.5">
                  <div className="text-[10px] text-subtle uppercase">Ending Equity</div>
                  <div className="font-semibold text-foreground num">
                    {formatMoney(simFinal, { decimals: 0 })}
                  </div>
                </div>
                <div className="rounded border border-border/60 bg-surface-2/40 px-2.5 py-1.5">
                  <div className="text-[10px] text-subtle uppercase">Sharpe Ratio</div>
                  <div className="font-semibold text-foreground num">
                    {formatRatio(simMetrics.sharpe_ratio ?? 0)}
                  </div>
                </div>
                <div className="rounded border border-border/60 bg-surface-2/40 px-2.5 py-1.5">
                  <div className="text-[10px] text-subtle uppercase">Max Drawdown</div>
                  <div className="font-semibold text-negative num">
                    {formatPercent(simMetrics.max_drawdown ?? 0)}
                  </div>
                </div>
                <div className="rounded border border-border/60 bg-surface-2/40 px-2.5 py-1.5">
                  <div className="text-[10px] text-subtle uppercase">Closed Trades</div>
                  <div className="font-semibold text-foreground num">
                    {simMetrics.total_trades ?? 0}
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Quick Actions & Guided Workflow */}
        <Card className="border-border bg-card xl:col-span-4">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Systematic Research Workflow</CardTitle>
            <CardDescription className="text-xs">
              Jump directly to any stage of your quant trading lifecycle
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {[
              {
                step: "01",
                title: "Market Data & CSV Import",
                desc: "NSE/BSE adapters & validated OHLCV upload",
                href: "/data-sources",
              },
              {
                step: "02",
                title: "Strategy Development",
                desc: "Visual builder, Marketplace or Python SDK",
                href: "/strategy-lab",
              },
              {
                step: "03",
                title: "Event-Driven Backtesting",
                desc: "Next-bar-open fills & Indian statutory costs",
                href: "/backtesting",
              },
              {
                step: "04",
                title: "Validation & Optimization",
                desc: "70/30 IS/OOS walk-forward & Monte Carlo",
                href: "/optimizer",
              },
              {
                step: "05",
                title: "Paper Deployment",
                desc: "₹10L account, kill switch & reconciled ledger",
                href: "/execution",
              },
              {
                step: "06",
                title: "Performance Monitoring",
                desc: `${experiments.length} saved runs & attribution analytics`,
                href: "/performance",
              },
            ].map((item) => (
              <Link
                key={item.step}
                href={item.href}
                className="flex items-center justify-between gap-3 rounded-md border border-border/60 bg-surface-2/40 px-3 py-2 transition-colors hover:border-primary/40 hover:bg-surface-2"
              >
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-[11px] font-semibold text-primary">
                    {item.step}
                  </span>
                  <div>
                    <div className="font-medium text-foreground">{item.title}</div>
                    <div className="text-[11px] text-subtle">{item.desc}</div>
                  </div>
                </div>
                <ArrowUpRight className="size-3.5 shrink-0 text-subtle" />
              </Link>
            ))}
          </CardContent>
        </Card>
        </div>
      </section>

      {/* Market Overview + Watchlist */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="border-border bg-card">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div>
              <CardTitle className="text-sm font-semibold">Indian Market Benchmarks</CardTitle>
              <CardDescription className="text-xs">NSE &amp; BSE sample snapshot</CardDescription>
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
            {INDIAN_BENCHMARKS.map((sym) => {
              const inst = getInstrument(sym);
              if (!inst) return null;
              return (
                <Link
                  key={sym}
                  href={`/markets?symbol=${encodeURIComponent(sym)}`}
                  className="flex items-center justify-between py-2 text-xs hover:bg-surface-2/40"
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

        {primaryWatchlist && (
          <Card className="border-border bg-card">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <div>
                <CardTitle className="text-sm font-semibold">{primaryWatchlist.name}</CardTitle>
                <CardDescription className="text-xs">Quick watchlist monitor</CardDescription>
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
                      <div className="max-w-[160px] truncate text-[11px] text-subtle">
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
      </div>

      <p className="text-right text-[11px] text-subtle">
        Signed in as {settings.displayName} · Simulated paper trading environment · No live brokerage
        orders
      </p>
    </div>
  );
}
