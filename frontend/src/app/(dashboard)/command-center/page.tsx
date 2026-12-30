"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  BookOpen,
  Briefcase,
  CheckCircle2,
  Code2,
  Cpu,
  Database,
  FlaskConical,
  GitCompareArrows,
  GraduationCap,
  Layers,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Store,
  Terminal,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";

import { EquityCurveChart } from "@/components/charts/equity-curve-chart";
import { NseMarketPulseSummaryCard } from "@/components/dashboard/nse-market-pulse";
import { TradeSignalsPanel } from "@/components/intelligence/trade-signals-panel";
import { useQuantEdge } from "@/components/providers/quantedge-store";
import { ActionClarityBar, ActionHint } from "@/components/shared/action-clarity";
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

const INDIAN_BENCHMARKS = [
  { id: "NSE:NIFTY50", fallbackKey: "NIFTY50" },
  { id: "NSE:NIFTYBANK", fallbackKey: "BANKNIFTY" },
  { id: "BSE:SENSEX", fallbackKey: "SENSEX" },
  { id: "NSE:NIFTYIT", fallbackKey: "INFY" },
  { id: "NSE:RELIANCE", fallbackKey: "RELIANCE" },
  { id: "NSE:HDFCBANK", fallbackKey: "HDFCBANK" },
];

type LiveQuote = {
  last_price: number;
  change_pct: number;
  source: "NSE CSV" | "SIM";
};

function toInstrumentId(raw: string): string {
  const clean = raw.trim().toUpperCase();
  if (clean.includes(":")) return clean;
  if (clean === "SENSEX") return "BSE:SENSEX";
  return `NSE:${clean}`;
}

function toBareSymbol(id: string): string {
  const parts = id.split(":");
  return parts.length > 1 ? parts.slice(1).join(":") : id;
}

type SimMode = "macd_portfolio" | "ensemble";

const EXPERIENCE_CARDS = [
  {
    id: "visual" as const,
    title: "Beginner",
    subtitle: "No-code visual builder & guided ₹10L practice",
    icon: GraduationCap,
  },
  {
    id: "hybrid" as const,
    title: "Intermediate",
    subtitle: "Multi-indicator strategies, optimizer & risk analytics",
    icon: Sliders,
  },
  {
    id: "developer" as const,
    title: "Advanced Algo",
    subtitle: "Python SDK, AST sandbox, experiments & REST APIs",
    icon: Code2,
  },
];

export default function CommandCenterPage() {
  const router = useRouter();
  const {
    activeWorkspace,
    settings,
    watchlists,
    strategies,
    experienceMode,
    setExperienceMode,
    setGuideOpen,
    activeRoleId,
  } = useQuantEdge();

  const [account, setAccount] = React.useState<PaperAccountSnapshot | null>(null);
  const [experiments, setExperiments] = React.useState<BackendExperimentSummary[]>([]);
  const [simMode, setSimMode] = React.useState<SimMode>("macd_portfolio");
  const [simCurve, setSimCurve] = React.useState<{ date: string; equity: number; benchmark: number }[]>([]);
  const [simMetrics, setSimMetrics] = React.useState<Record<string, number> | null>(null);
  const [simLoading, setSimLoading] = React.useState(true);
  const [seedingDemo, setSeedingDemo] = React.useState(false);
  const [backendOnline, setBackendOnline] = React.useState<boolean | null>(null);
  const [liveWatchlist, setLiveWatchlist] = React.useState<{ name: string; symbols: string[] } | null>(null);
  const [liveQuotes, setLiveQuotes] = React.useState<Record<string, LiveQuote>>({});

  const handleSeedDemoTrades = React.useCallback(async () => {
    setSeedingDemo(true);
    try {
      const res = await quantEdgeApi.seedFullDemoSuite();
      setAccount(res.account);
      try {
        const expRes = await quantEdgeApi.listExperiments();
        setExperiments(expRes.experiments);
      } catch {
        // ignore if experiments refresh fails
      }
      toast.success(
        `Demo suite ready (${res.paper_orders_seeded} orders, ${res.journal_entries_seeded} journal, ${res.backtests_seeded} backtests)`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load full demo suite");
    } finally {
      setSeedingDemo(false);
    }
  }, []);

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
    // Load fast KPI, experiment counts, active watchlist, and live quotes immediately
    Promise.all([
      quantEdgeApi.getPaperAccount(),
      quantEdgeApi.listExperiments(),
      quantEdgeApi.listWatchlists().catch(() => ({ watchlists: [] })),
    ])
      .then(async ([acct, exps, wlRes]) => {
        if (!active) return;
        setAccount(acct);
        setExperiments(exps.experiments.slice(0, 6));
        const firstWl = wlRes.watchlists[0];
        if (firstWl) {
          setLiveWatchlist({ name: firstWl.name, symbols: firstWl.symbols });
        } else {
          setLiveWatchlist(null);
        }
        setBackendOnline(true);

        const benchIds = INDIAN_BENCHMARKS.map((b) => b.id);
        const wlIds = (firstWl?.symbols ?? []).slice(0, 6).map(toInstrumentId);
        const allIds = Array.from(new Set([...benchIds, ...wlIds]));
        const nseIds = allIds.filter((id) => id.startsWith("NSE:"));
        if (allIds.length === 0) return;

        const [sampleRes, nseRes] = await Promise.all([
          quantEdgeApi.getQuotes(allIds, "quantedge_sample").catch(() => ({ quotes: [] })),
          nseIds.length > 0
            ? quantEdgeApi.getQuotes(nseIds, "nse_market_watch").catch(() => ({ quotes: [] }))
            : Promise.resolve({ quotes: [] }),
        ]);
        if (!active) return;
        const map: Record<string, LiveQuote> = {};
        for (const q of sampleRes.quotes as { instrument_id?: string; last_price?: number; change_pct?: number }[]) {
          if (q.instrument_id && typeof q.last_price === "number") {
            map[q.instrument_id] = {
              last_price: q.last_price,
              change_pct: Number(q.change_pct ?? 0),
              source: "SIM",
            };
          }
        }
        for (const q of nseRes.quotes as { instrument_id?: string; last_price?: number; change_pct?: number }[]) {
          if (q.instrument_id && typeof q.last_price === "number") {
            map[q.instrument_id] = {
              last_price: q.last_price,
              change_pct: Number(q.change_pct ?? 0),
              source: "NSE CSV",
            };
          }
        }
        setLiveQuotes(map);
      })
      .catch(() => {
        if (active) setBackendOnline(false);
      });

    quantEdgeApi
      .runPortfolioBacktest({
        strategy_key: "macd_momentum",
        start_date: "2026-06-28",
        end_date: "2026-12-28",
        initial_capital: 1_000_000,
        max_open_positions: 5,
        max_exposure_pct: 0.7,
      })
      .then((pbt) => {
        if (!active) return;
        setSimCurve(pbt.equity_curve);
        setSimMetrics(pbt.metrics);
        setBackendOnline(true);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setSimLoading(false);
      });

    return () => {
      active = false;
    };
  }, [activeWorkspace.id, settings.role]);

  const primaryWatchlist = liveWatchlist ?? watchlists[0];
  const hasLiveQuotes = Object.keys(liveQuotes).length > 0;
  const simFinal = simMetrics?.final_equity ?? 1_000_000;
  const simPnl = simFinal - 1_000_000;
  const simRet = simMetrics?.total_return ?? 0;

  return (
    <div className="space-y-6">
      {/* Unified Experience Level Switcher (Always visible so users can switch screens instantly) */}
      <div className="flex flex-col gap-4 border-b border-border/70 pb-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
                {experienceMode === "visual"
                  ? "Beginner Trading Studio"
                  : experienceMode === "hybrid"
                    ? "Systematic Trader Command Center"
                    : "Quant & Algo Engineering Terminal"}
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
              <span className="font-medium text-foreground">{activeWorkspace.name}</span> · Role:{" "}
              <code className="text-primary">{activeRoleId}</code>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setGuideOpen(true)}
            >
              <BookOpen className="size-3.5" />
              What is What?
            </Button>
            <ActionHint tip="Opens your virtual ₹10,00,000 paper trading terminal (place orders, TWAP/VWAP, reset, or kill switch).">
              <Button variant="outline" size="sm" asChild>
                <Link href="/execution">
                  <Layers className="size-3.5" />
                  Paper Account
                </Link>
              </Button>
            </ActionHint>
            <ActionHint
              tip={
                experienceMode === "developer"
                  ? "Opens the AST-validated Python Strategy SDK editor and sandboxed backtester."
                  : "Opens Backtesting Studio to test rules on real 2016–2021 NSE data with statutory costs & Monte Carlo."
              }
            >
              <Button size="sm" asChild>
                <Link href={experienceMode === "developer" ? "/python-workspace" : "/backtesting"}>
                  {experienceMode === "developer" ? (
                    <>
                      <Code2 className="size-3.5" />
                      Python Workspace
                    </>
                  ) : (
                    <>
                      <FlaskConical className="size-3.5" />
                      Run Backtest
                    </>
                  )}
                </Link>
              </Button>
            </ActionHint>
          </div>
        </div>

        <ActionClarityBar
          dataLabel="Live ₹10L Paper Ledger + NSE CSV Snapshot"
          dataTone="positive"
          items={[
            { action: "Switch Mode", outcome: "Changes UI complexity while sharing the same ₹10L account & strategies" },
            { action: "Click KPI / Stock", outcome: "Jumps directly to Portfolio, Chart, or Paper Order ticket" },
            { action: "Load Full Demo Suite", outcome: "Seeds 4 virtual NSE holdings, 4 journal reviews & 3 backtest experiments" },
          ]}
        />

        {/* 3 Distinct Experience Mode Selector Cards */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {EXPERIENCE_CARDS.map((card) => {
            const Icon = card.icon;
            const active = experienceMode === card.id;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => {
                  setExperienceMode(card.id);
                  toast.info(`Switched screen to ${card.title} Experience`);
                }}
                className={cn(
                  "flex cursor-pointer items-center gap-3 rounded-xl border p-3.5 text-left transition-all duration-150 ease-out active:scale-[0.99]",
                  active
                    ? "border-primary/60 bg-primary/10 shadow-[inset_0_1px_0_0_rgba(85,214,194,0.2)]"
                    : "border-border/80 bg-card hover:-translate-y-0.5 hover:border-primary/40 hover:bg-surface-2/70 hover:shadow-[0_10px_24px_-14px_rgba(0,0,0,0.65)]",
                )}
              >
                <span
                  className={cn(
                    "flex size-9 shrink-0 items-center justify-center rounded-lg border",
                    active
                      ? "border-primary/40 bg-primary/20 text-primary"
                      : "border-border bg-surface-2 text-muted-foreground",
                  )}
                >
                  <Icon className="size-4" />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-foreground">{card.title}</span>
                    {active && (
                      <span className="rounded bg-primary px-1.5 py-0.5 text-[9px] font-bold text-primary-foreground uppercase">
                        Active
                      </span>
                    )}
                  </div>
                  <p className="truncate text-[11px] text-muted-foreground">{card.subtitle}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* SCREEN 1: BEGINNER / VISUAL MODE                                      */}
      {/* ===================================================================== */}
      {experienceMode === "visual" && (
        <div className="space-y-6">
          {/* Simple 3-Card Financial Summary */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <MetricCard
              label="Your Practice Money (Paper)"
              value={formatMoney(account?.total_equity ?? 1_000_000, { decimals: 2 })}
              delta="100% risk-free virtual ₹10 Lakhs"
              deltaTone="positive"
              icon={Wallet}
              href="/portfolio"
            />
            <MetricCard
              label="Practice Profit / Loss"
              value={formatMoney(account?.net_pnl ?? 0, { decimals: 2, signed: true })}
              delta={account?.reconciliation.reconciled ? "All trades verified" : "Ready to start"}
              deltaTone={(account?.net_pnl ?? 0) >= 0 ? "positive" : "negative"}
              icon={TrendingUp}
              href="/performance"
            />
            <MetricCard
              label="Safety Guardrails"
              value={account?.risk_limits.kill_switch_active ? "Paused" : "Protected"}
              delta="Max ₹10,000 daily loss cap"
              deltaTone="positive"
              sublabel="No real money"
              icon={ShieldCheck}
              href="/risk"
            />
          </div>

          {/* Interactive 4-Step Getting-Started Checklist */}
          {(() => {
            const steps = [
              {
                id: "pulse",
                title: "1. Check BUY / HOLD / SELL Signals",
                desc: "Plain-English stock ideas with Stop-Loss (₹), Target (₹) and why.",
                href: "/portfolio#trade-signals",
                done: true,
                badge: "Start Here",
                tone: "info" as const,
              },
              {
                id: "backtest",
                title: "2. See Why a Strategy Fits & Backtest",
                desc: "Read the Strategy Advisor ('Why This Strategy?') and test on real NSE data.",
                href: "/backtesting",
                done: experiments.length > 0,
                badge: experiments.length > 0 ? "Done" : "Next Step",
                tone: experiments.length > 0 ? ("positive" as const) : ("warning" as const),
              },
              {
                id: "paper",
                title: "3. Place a Risk-Free ₹10L Paper Order",
                desc: "Practice buying/selling NSE stocks with virtual money — zero real loss risk.",
                href: "/execution",
                done: (account?.reconciliation.ledger_entries_count ?? 0) > 1,
                badge: (account?.reconciliation.ledger_entries_count ?? 0) > 1 ? "Done" : "Pending",
                tone:
                  (account?.reconciliation.ledger_entries_count ?? 0) > 1
                    ? ("positive" as const)
                    : ("neutral" as const),
              },
              {
                id: "risk",
                title: "4. Stress-Test Your Portfolio Risk",
                desc: "Click '-10% Black Swan' on Portfolio to see your exact rupee crash impact.",
                href: "/portfolio",
                secondaryHref: "/settings",
                done: Boolean(account?.risk_limits),
                badge: "Ready",
                tone: "positive" as const,
              },
            ];
            const completed = steps.filter((s) => s.done).length;
            return (
              <Card className="qe-panel">
                <CardHeader className="flex flex-col gap-2 pb-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <CardTitle className="text-sm font-semibold">
                      Start Algo Trading in 4 Steps
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Guided checklist synced with your live ₹10L paper workspace
                    </CardDescription>
                  </div>
                  <StatusBadge
                    label={`${completed} / 4 completed`}
                    tone={completed === 4 ? "positive" : "info"}
                    dot
                  />
                </CardHeader>
                <CardContent className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  {steps.map((step, idx) => (
                    <div
                      key={step.id}
                      className="qe-interactive flex flex-col justify-between gap-2 rounded-lg border border-border/70 bg-surface-2/40 p-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[10px] font-semibold text-primary">
                            0{idx + 1}
                          </span>
                          <StatusBadge label={step.badge} tone={step.tone} />
                        </div>
                        <Link
                          href={step.href}
                          className="block text-xs font-semibold text-foreground hover:text-primary hover:underline"
                        >
                          {step.title}
                        </Link>
                        <p className="text-[11px] leading-snug text-muted-foreground">
                          {step.desc}
                        </p>
                      </div>
                      <div className="flex items-center justify-between pt-1 text-[11px]">
                        <Link
                          href={step.href}
                          className="inline-flex items-center gap-0.5 font-medium text-primary hover:underline"
                        >
                          Open <ArrowUpRight className="size-3" />
                        </Link>
                        {step.secondaryHref && (
                          <Link
                            href={step.secondaryHref}
                            className="text-subtle hover:text-foreground hover:underline"
                          >
                            Security →
                          </Link>
                        )}
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            );
          })()}

          {/* 3 Guided Big Action Cards */}
          <section className="space-y-3">
            <span className="eyebrow">Start in 3 Simple Steps — Zero Coding Needed</span>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              {[
                {
                  step: "Step 1",
                  title: "Pick a Ready-Made Strategy",
                  desc: "Browse proven templates like EMA Crossover or RSI Dip Buyer explained in plain English and clone in one click.",
                  cta: "Explore Marketplace",
                  href: "/marketplace",
                  icon: Store,
                },
                {
                  step: "Step 2",
                  title: "Build Rules Visually",
                  desc: "Use simple IF / AND / THEN blocks (e.g., IF RSI < 30 THEN BUY) with built-in stop-loss protection.",
                  cta: "Open Visual Builder",
                  href: "/strategy-lab",
                  icon: Sparkles,
                },
                {
                  step: "Step 3",
                  title: "Practice with ₹10,00,000",
                  desc: "Place simulated NSE equity orders, see real Indian brokerage & tax impact, and reset your balance anytime.",
                  cta: "Try Paper Trading",
                  href: "/execution",
                  icon: Layers,
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <Card key={item.step} className="qe-panel qe-interactive flex flex-col justify-between">
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between">
                        <span className="rounded bg-primary/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-primary uppercase">
                          {item.step}
                        </span>
                        <Icon className="size-4 text-primary" />
                      </div>
                      <CardTitle className="pt-2 text-base font-semibold">{item.title}</CardTitle>
                      <CardDescription className="text-xs leading-relaxed">
                        {item.desc}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="pt-2">
                      <Button size="sm" variant="outline" asChild className="w-full">
                        <Link href={item.href}>
                          {item.cta}
                          <ArrowUpRight className="size-3.5" />
                        </Link>
                      </Button>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </section>

          {/* Plain-English 6-Month Preview + Learning Strip */}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            <Card className="qe-panel xl:col-span-8">
              <CardHeader className="pb-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-sm font-semibold">
                      How ₹10,00,000 Performed in a 6-Month Practice Test
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Sample NSE dataset · includes simulated Indian brokerage &amp; taxes (not a
                      future guarantee)
                    </CardDescription>
                  </div>
                  {simMetrics && (
                    <StatusBadge
                      label={`${formatPercent(simRet)} (${formatMoney(simPnl, { decimals: 0, signed: true })})`}
                      tone={simPnl >= 0 ? "positive" : "negative"}
                      className="num"
                    />
                  )}
                </div>
              </CardHeader>
              <CardContent>
                {simCurve.length > 0 ? (
                  <EquityCurveChart data={simCurve} currency="INR" showBenchmark height={250} />
                ) : (
                  <div className="flex h-[250px] flex-col items-center justify-center gap-2 rounded-md border border-dashed border-border/70 bg-surface-2/30 text-xs text-muted-foreground">
                    <RefreshCw className={cn("size-4 text-primary", simLoading && "animate-spin")} />
                    <span>
                      {simLoading
                        ? "Running 6-month chronological NIFTY 50 simulation..."
                        : "Simulation ready — reload or run from Backtesting Studio"}
                    </span>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="qe-panel xl:col-span-4">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                  <BookOpen className="size-4 text-primary" />
                  Beginner Glossary
                </CardTitle>
                <CardDescription className="text-xs">Key terms in plain English</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                {[
                  {
                    term: "Backtesting",
                    meaning:
                      "Testing your trading rules on past prices to see how they would have behaved before risking anything.",
                  },
                  {
                    term: "Stop-Loss",
                    meaning:
                      "An automatic safety exit that sells a stock if it drops by a set % (e.g. 3%) to cap your loss.",
                  },
                  {
                    term: "Max Drawdown",
                    meaning:
                      "The largest temporary peak-to-bottom dip your portfolio experienced—lower means a smoother ride.",
                  },
                ].map((g) => (
                  <div key={g.term} className="rounded-lg border border-border/60 bg-surface-2/40 p-3">
                    <div className="font-semibold text-foreground">{g.term}</div>
                    <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                      {g.meaning}
                    </p>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SCREEN 2: INTERMEDIATE / HYBRID MODE                                  */}
      {/* ===================================================================== */}
      {experienceMode === "hybrid" && (
        <div className="space-y-7">
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="eyebrow">Live Paper Account (QE-PAPER-INR-001)</span>
                <span className="h-px w-8 bg-border" />
                <span className="text-[11px] text-subtle">Real-time ledger state · INR</span>
              </div>
              <div className="flex items-center gap-3">
                {account && account.open_positions_count === 0 && (
                  <Button
                    variant="outline"
                    size="xs"
                    disabled={seedingDemo}
                    onClick={() => void handleSeedDemoTrades()}
                  >
                    {seedingDemo ? <RefreshCw className="size-3 animate-spin" /> : <Play className="size-3" />}
                    Load Full Demo Suite
                  </Button>
                )}
                <Link href="/execution" className="text-[11px] font-medium text-primary hover:underline">
                  Manage Account &amp; Reset →
                </Link>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <MetricCard
                label="Paper Account Equity"
                value={formatMoney(account?.total_equity ?? 1_000_000, { decimals: 2 })}
                delta={account ? formatPercent(account.total_return_pct) : "₹10,00,000 initial"}
                deltaTone={(account?.total_return_pct ?? 0) >= 0 ? "positive" : "negative"}
                sublabel="INR · Simulated"
                icon={Briefcase}
                href="/portfolio"
              />
              <MetricCard
                label="Available Cash"
                value={formatMoney(account?.available_cash ?? 1_000_000, { decimals: 2 })}
                delta={`${formatPercent(1 - (account?.exposure_pct ?? 0), { signed: false, decimals: 1 })} cash`}
                sublabel="70% exposure cap"
                icon={Wallet}
                href="/execution"
              />
              <MetricCard
                label="Net P&L (After Costs)"
                value={formatMoney(account?.net_pnl ?? 0, { decimals: 2, signed: true })}
                delta={account?.reconciliation.reconciled ? "Ledger Reconciled" : "Paper Ledger"}
                deltaTone={(account?.net_pnl ?? 0) >= 0 ? "positive" : "negative"}
                sublabel={`Costs ${formatMoney(account?.total_trading_costs ?? 0)}`}
                icon={TrendingUp}
                href="/performance"
              />
              <MetricCard
                label="Positions & Risk Cap"
                value={`${account?.open_positions_count ?? 0} / ${account?.risk_limits.max_open_positions ?? 10}`}
                delta={
                  account?.risk_limits.kill_switch_active
                    ? "KILL SWITCH ACTIVE"
                    : `${strategies.filter((s) => s.status === "active").length} active strategies`
                }
                deltaTone={account?.risk_limits.kill_switch_active ? "negative" : "positive"}
                sublabel={`₹${(account?.risk_limits.daily_loss_limit_inr ?? 10000).toLocaleString("en-IN")} daily cap`}
                icon={account?.risk_limits.kill_switch_active ? ShieldAlert : CheckCircle2}
                href="/positions"
              />
            </div>
          </section>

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
              <Card className="qe-panel xl:col-span-8">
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
                      Next-bar-open fills + Indian statutory costs (brokerage, STT, GST, stamp duty)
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
                      onClick={() => void runSimulation(simMode)}
                    >
                      {simLoading ? <RefreshCw className="size-3 animate-spin" /> : <Play className="size-3" />}
                      Run
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  {simCurve.length > 0 ? (
                    <EquityCurveChart data={simCurve} currency="INR" showBenchmark height={280} />
                  ) : (
                    <div className="flex h-[280px] flex-col items-center justify-center gap-2 rounded-md border border-dashed border-border/70 bg-surface-2/30 text-xs text-muted-foreground">
                      <RefreshCw className={cn("size-4 text-primary", simLoading && "animate-spin")} />
                      <span>
                        {simLoading
                          ? "Running 6-month chronological NIFTY 50 simulation..."
                          : "Click Run to simulate ₹10,00,000 over 6 months"}
                      </span>
                    </div>
                  )}
                  {simMetrics && (
                    <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                      <div className="rounded border border-border/60 bg-surface-2/40 px-2.5 py-1.5">
                        <div className="text-[10px] text-subtle uppercase">Ending Equity</div>
                        <div className="font-semibold text-foreground num">{formatMoney(simFinal, { decimals: 0 })}</div>
                      </div>
                      <div className="rounded border border-border/60 bg-surface-2/40 px-2.5 py-1.5">
                        <div className="text-[10px] text-subtle uppercase">Sharpe Ratio</div>
                        <div className="font-semibold text-foreground num">{formatRatio(simMetrics.sharpe_ratio ?? 0)}</div>
                      </div>
                      <div className="rounded border border-border/60 bg-surface-2/40 px-2.5 py-1.5">
                        <div className="text-[10px] text-subtle uppercase">Max Drawdown</div>
                        <div className="font-semibold text-negative num">{formatPercent(simMetrics.max_drawdown ?? 0)}</div>
                      </div>
                      <div className="rounded border border-border/60 bg-surface-2/40 px-2.5 py-1.5">
                        <div className="text-[10px] text-subtle uppercase">Closed Trades</div>
                        <div className="font-semibold text-foreground num">{simMetrics.total_trades ?? 0}</div>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card className="qe-panel xl:col-span-4">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-semibold">Systematic Research Workflow</CardTitle>
                  <CardDescription className="text-xs">End-to-end quant lifecycle</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2 text-xs">
                  {[
                    { step: "01", title: "Market Data & CSV Import", desc: "NSE/BSE adapters & OHLCV upload", href: "/data-sources" },
                    { step: "02", title: "Strategy Development", desc: "Visual builder or Marketplace", href: "/strategy-lab" },
                    { step: "03", title: "Event-Driven Backtesting", desc: "IS/OOS 70/30 & Monte Carlo", href: "/backtesting" },
                    { step: "04", title: "Walk-Forward Optimizer", desc: "Anti-overfitting parameter grid", href: "/optimizer" },
                    { step: "05", title: "Paper Deployment", desc: "₹10L account & kill switch", href: "/execution" },
                    { step: "06", title: "Performance Monitoring", desc: `${experiments.length} saved experiments`, href: "/performance" },
                  ].map((item) => (
                    <Link
                      key={item.step}
                      href={item.href}
                      className="qe-interactive group flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-surface-2/40 px-3 py-2"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-[11px] font-semibold text-primary">{item.step}</span>
                        <div>
                          <div className="font-medium text-foreground transition-colors group-hover:text-primary">{item.title}</div>
                          <div className="text-[11px] text-subtle">{item.desc}</div>
                        </div>
                      </div>
                      <ArrowUpRight className="size-3.5 shrink-0 text-subtle transition-all duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary" />
                    </Link>
                  ))}
                </CardContent>
              </Card>
            </div>
          </section>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card className="qe-panel">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <div>
                  <CardTitle className="text-sm font-semibold">Indian Market Benchmarks</CardTitle>
                  <CardDescription className="text-xs">
                    {hasLiveQuotes ? "Live backend NSE CSV & sample quotes" : "NSE & BSE sample snapshot"}
                  </CardDescription>
                </div>
                <Link href="/markets" className="inline-flex items-center gap-0.5 text-xs font-medium text-primary hover:underline">
                  All Markets <ArrowUpRight className="size-3" />
                </Link>
              </CardHeader>
              <CardContent className="divide-y divide-border/50">
                {INDIAN_BENCHMARKS.map(({ id, fallbackKey }) => {
                  const inst = getInstrument(fallbackKey);
                  const live = liveQuotes[id];
                  if (!inst && !live) return null;
                  const price = live?.last_price ?? inst?.price ?? 0;
                  const changePct = live?.change_pct ?? inst?.changePct ?? 0;
                  const display =
                    id === "NSE:NIFTYIT" ? "NIFTY IT" : id === "NSE:NIFTYBANK" ? "NIFTY BANK" : (inst?.displaySymbol ?? toBareSymbol(id));
                  const exchange = id.split(":")[0] ?? inst?.exchange ?? "NSE";
                  return (
                    <Link
                      key={id}
                      href={`/markets?symbol=${encodeURIComponent(id)}`}
                      className="qe-row-link group -mx-2 flex items-center justify-between rounded-md px-2 py-2 text-xs"
                    >
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-foreground transition-colors group-hover:text-primary">{display}</span>
                          {live && (
                            <span
                              className={cn(
                                "rounded px-1 py-0.5 text-[9px] font-semibold",
                                live.source === "NSE CSV"
                                  ? "border border-primary/30 bg-primary/10 text-primary"
                                  : "bg-surface-2 text-subtle",
                              )}
                            >
                              {live.source}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-subtle">{exchange}</div>
                      </div>
                      <div className="flex items-center gap-2 text-right num">
                        <div>
                          <div className="font-medium text-foreground">{formatPrice(price, "INR", inst?.decimals ?? 2)}</div>
                          <div className={changePct >= 0 ? "text-positive" : "text-negative"}>{formatPercent(changePct)}</div>
                        </div>
                        <ArrowUpRight className="size-3.5 text-primary opacity-0 transition-all duration-150 group-hover:opacity-100" />
                      </div>
                    </Link>
                  );
                })}
              </CardContent>
            </Card>

            {primaryWatchlist && (
              <Card className="qe-panel">
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <div>
                    <CardTitle className="text-sm font-semibold">{primaryWatchlist.name}</CardTitle>
                    <CardDescription className="text-xs">
                      {liveWatchlist ? "Workspace-persisted live watchlist" : "Quick watchlist monitor"}
                    </CardDescription>
                  </div>
                  <Link href="/watchlists" className="inline-flex items-center gap-0.5 text-xs font-medium text-primary hover:underline">
                    Manage <ArrowUpRight className="size-3" />
                  </Link>
                </CardHeader>
                <CardContent className="divide-y divide-border/50">
                  {primaryWatchlist.symbols.slice(0, 6).map((rawSym) => {
                    const instId = toInstrumentId(rawSym);
                    const bare = toBareSymbol(instId);
                    const inst = getInstrument(bare);
                    const live = liveQuotes[instId];
                    if (!inst && !live) return null;
                    const price = live?.last_price ?? inst?.price ?? 0;
                    const changePct = live?.change_pct ?? inst?.changePct ?? 0;
                    return (
                      <Link
                        key={instId}
                        href={`/markets?symbol=${encodeURIComponent(instId)}`}
                        className="qe-row-link group -mx-2 flex items-center justify-between rounded-md px-2 py-2 text-xs"
                      >
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-foreground transition-colors group-hover:text-primary">{inst?.displaySymbol ?? bare}</span>
                            {live && (
                              <span
                                className={cn(
                                  "rounded px-1 py-0.5 text-[9px] font-semibold",
                                  live.source === "NSE CSV"
                                    ? "border border-primary/30 bg-primary/10 text-primary"
                                    : "bg-surface-2 text-subtle",
                                )}
                              >
                                {live.source}
                              </span>
                            )}
                          </div>
                          <div className="max-w-[160px] truncate text-[11px] text-subtle">{inst?.name ?? instId}</div>
                        </div>
                        <div className="flex items-center gap-2 text-right num">
                          <div>
                            <div className="font-medium text-foreground">{formatPrice(price, "INR", inst?.decimals ?? 2)}</div>
                            <div className={changePct >= 0 ? "text-positive" : "text-negative"}>{formatPercent(changePct)}</div>
                          </div>
                          <ArrowUpRight className="size-3.5 text-primary opacity-0 transition-all duration-150 group-hover:opacity-100" />
                        </div>
                      </Link>
                    );
                  })}
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SCREEN 3: ADVANCED ALGO / DEVELOPER & QUANT TERMINAL                  */}
      {/* ===================================================================== */}
      {experienceMode === "developer" && (
        <div className="space-y-6">
          {/* Compact Institutional Telemetry Bar */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <MetricCard
              label="Paper Equity (INR)"
              value={formatMoney(account?.total_equity ?? 1_000_000, { decimals: 2 })}
              delta={account?.reconciliation.reconciled ? "Ledger Δ ₹0.00" : "Check Ledger"}
              deltaTone="positive"
              icon={Terminal}
              href="/portfolio"
            />
            <MetricCard
              label="Persisted Experiments"
              value={String(experiments.length)}
              delta="IS/OOS + Monte Carlo"
              sublabel="SQLite / PG"
              icon={GitCompareArrows}
              href="/experiments"
            />
            <MetricCard
              label="Causal Algorithm Engine"
              value="25 Operational"
              delta="Zero look-ahead verified"
              deltaTone="positive"
              sublabel="NumPy + Pandas"
              icon={Cpu}
              href="/algorithms"
            />
            <MetricCard
              label="Execution Sandbox Policy"
              value="AST Validated"
              delta={backendOnline ? "FastAPI :8000 OK" : "API Offline"}
              deltaTone={backendOnline ? "positive" : "warning"}
              sublabel="RBAC enforced"
              icon={Code2}
              href="/python-workspace"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            {/* Left: Python Strategy SDK Quick Launch + Direct Quant Tools */}
            <div className="space-y-4 xl:col-span-6">
              <Card className="qe-panel">
                <CardHeader className="flex flex-row items-center justify-between pb-2">
                  <div>
                    <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                      <Code2 className="size-4 text-primary" />
                      QuantEdge Python Strategy SDK
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Causal signal contract validated via AST before sandboxed worker execution
                    </CardDescription>
                  </div>
                  <Button size="xs" asChild>
                    <Link href="/python-workspace">Open Editor →</Link>
                  </Button>
                </CardHeader>
                <CardContent>
                  <pre className="overflow-x-auto rounded-lg border border-border bg-background p-3.5 font-mono text-[11px] leading-relaxed text-muted-foreground">
                    <code>{`def generate_signals(df: pd.DataFrame, params: dict) -> pd.Series:
    fast = df["close"].ewm(span=params["fast_period"], adjust=False).mean()
    slow = df["close"].ewm(span=params["slow_period"], adjust=False).mean()
    buy  = (fast > slow) & (fast.shift(1) <= slow.shift(1))
    sell = (fast < slow) & (fast.shift(1) >= slow.shift(1))
    return pd.Series(0, index=df.index).mask(buy, 1).mask(sell, -1)`}</code>
                  </pre>
                </CardContent>
              </Card>

              <div className="grid grid-cols-2 gap-3">
                {[
                  { title: "Walk-Forward Optimizer", desc: "70/30 IS/OOS robustness grid", href: "/optimizer", icon: Sliders },
                  { title: "Algorithm Catalogue", desc: "25 causal indicators + stats", href: "/algorithms", icon: Cpu },
                  { title: "CSV OHLCV Ingestion", desc: "Strict OHLC bounds validator", href: "/data-sources", icon: Database },
                  { title: "REST & OpenAPI Docs", desc: "Live Swagger on :8000/docs", href: "/developer-api", icon: Terminal },
                ].map((tool) => {
                  const Icon = tool.icon;
                  return (
                    <Link
                      key={tool.href}
                      href={tool.href}
                      className="qe-panel qe-interactive group flex items-start gap-2.5 p-3.5"
                    >
                      <Icon className="mt-0.5 size-4 shrink-0 text-primary transition-transform duration-150 group-hover:scale-110" />
                      <div>
                        <div className="text-xs font-semibold text-foreground transition-colors group-hover:text-primary">{tool.title}</div>
                        <div className="text-[11px] text-subtle">{tool.desc}</div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>

            {/* Right: Persisted Experiments + Governance Quick Access */}
            <Card className="qe-panel xl:col-span-6">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <div>
                  <CardTitle className="text-sm font-semibold">Recent Backtest Experiments</CardTitle>
                  <CardDescription className="text-xs">
                    Persisted runs from <code>GET /api/v1/backtests</code>
                  </CardDescription>
                </div>
                <Link href="/experiments" className="text-xs font-medium text-primary hover:underline">
                  All Experiments →
                </Link>
              </CardHeader>
              <CardContent className="space-y-3 overflow-x-auto text-xs">
                {experiments.length === 0 ? (
                  <p className="rounded border border-dashed border-border p-4 text-center text-subtle">
                    No persisted experiments yet. Run a backtest in Backtesting Studio.
                  </p>
                ) : (
                  <table className="w-full text-left">
                    <thead>
                      <tr className="border-b border-border text-[10px] text-subtle uppercase">
                        <th className="py-1.5">Run ID</th>
                        <th className="py-1.5">Strategy</th>
                        <th className="py-1.5">Symbol</th>
                        <th className="py-1.5 text-right">Return</th>
                        <th className="py-1.5 text-right">Sharpe</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/50">
                      {experiments.map((exp) => (
                        <tr
                          key={exp.run_id}
                          tabIndex={0}
                          role="button"
                          onClick={() =>
                            router.push(
                              `/backtesting?strategy=${encodeURIComponent(exp.strategy_id || exp.strategy_name)}&symbol=${encodeURIComponent(exp.instrument_id)}`,
                            )
                          }
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              router.push(
                                `/backtesting?strategy=${encodeURIComponent(exp.strategy_id || exp.strategy_name)}&symbol=${encodeURIComponent(exp.instrument_id)}`,
                              );
                            }
                          }}
                          className="qe-row-link focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                        >
                          <td className="py-2 pl-1 font-mono text-[11px] text-foreground">{exp.run_id}</td>
                          <td className="py-2 text-muted-foreground">{exp.strategy_name}</td>
                          <td className="py-2 font-mono text-[11px] text-primary">{exp.instrument_id}</td>
                          <td
                            className={`py-2 text-right font-semibold num ${
                              (exp.metrics.total_return ?? 0) >= 0 ? "text-positive" : "text-negative"
                            }`}
                          >
                            {formatPercent(exp.metrics.total_return ?? 0)}
                          </td>
                          <td className="py-2 pr-1 text-right num">
                            {formatRatio(exp.metrics.sharpe_ratio ?? 0)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      <TradeSignalsPanel compact />

      <NseMarketPulseSummaryCard />

      <p className="text-right text-[11px] text-subtle">
        Signed in as {settings.displayName} · Simulated paper trading environment · No live brokerage
        orders
      </p>
    </div>
  );
}
