"use client";

import * as React from "react";
import Link from "next/link";
import {
  Activity,
  ArrowUpRight,
  BrainCircuit,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
} from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/layout/page-header";
import { StrategyAdvisorCard } from "@/components/intelligence/strategy-advisor-card";
import { TradeSignalsPanel } from "@/components/intelligence/trade-signals-panel";
import { useQuantEdge } from "@/components/providers/quantedge-store";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  quantEdgeApi,
  type MarketRegimeResponse,
  type QuantAssistantResponse,
  type QuantScreenerResponse,
  type StrategyHealthResponse,
} from "@/lib/api-client";
import { formatPercent, formatPrice } from "@/lib/format";

type ScreenerPreset =
  | "all"
  | "near_52w_high"
  | "near_52w_low"
  | "momentum_leaders"
  | "high_turnover"
  | "unusual_activity";

const QUICK_PROMPTS = [
  "Which strategy should I use right now and why?",
  "Why did NIFTY 50 move today?",
  "Which stocks have unusual volume or pre-open activity?",
  "What is the current market regime?",
  "Which strategies are healthy or degraded?",
  "How is my ₹10L portfolio risk and drawdown?",
  "Show stocks near 52-week highs and lows.",
];

const ADVISOR_SYMBOLS = [
  "NSE:RELIANCE",
  "NSE:HDFCBANK",
  "NSE:ICICIBANK",
  "NSE:INFY",
  "NSE:TCS",
  "NSE:SBIN",
  "NSE:BHARTIARTL",
];

export default function QuantIntelligencePage() {
  const { activeWorkspace, activeUserId } = useQuantEdge();
  const [regime, setRegime] = React.useState<MarketRegimeResponse | null>(null);
  const [health, setHealth] = React.useState<StrategyHealthResponse | null>(null);
  const [screener, setScreener] = React.useState<QuantScreenerResponse | null>(null);
  const [preset, setPreset] = React.useState<ScreenerPreset>("all");
  const [search, setSearch] = React.useState("");
  const [refreshing, setRefreshing] = React.useState(false);
  const [advisorSymbol, setAdvisorSymbol] = React.useState("NSE:RELIANCE");

  const [question, setQuestion] = React.useState("");
  const [asking, setAsking] = React.useState(false);
  const [answer, setAnswer] = React.useState<QuantAssistantResponse | null>(null);

  const loadAll = React.useCallback(async () => {
    setRefreshing(true);
    try {
      const [regRes, hRes, scRes] = await Promise.all([
        quantEdgeApi.getMarketRegime(),
        quantEdgeApi.getStrategyHealth(),
        quantEdgeApi.getQuantScreener({ preset, search }),
      ]);
      setRegime(regRes);
      setHealth(hRes);
      setScreener(scRes);
    } catch {
      toast.error("Failed to refresh Quant Intelligence");
    } finally {
      setRefreshing(false);
    }
  }, [preset, search]);

  React.useEffect(() => {
    let active = true;
    Promise.all([
      quantEdgeApi.getMarketRegime(),
      quantEdgeApi.getStrategyHealth(),
      quantEdgeApi.askQuantAssistant("Why did NIFTY 50 move today?"),
    ])
      .then(([regRes, hRes, ansRes]) => {
        if (!active) return;
        setRegime(regRes);
        setHealth(hRes);
        setAnswer(ansRes);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [activeWorkspace.id, activeUserId]);

  React.useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      quantEdgeApi
        .getQuantScreener({ preset, search })
        .then((res) => {
          if (active) setScreener(res);
        })
        .catch(() => {});
    }, 150);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [preset, search]);

  const handleAsk = async (q: string) => {
    const trimmed = q.trim();
    if (trimmed.length < 2) return;
    setQuestion(trimmed);
    setAsking(true);
    try {
      const res = await quantEdgeApi.askQuantAssistant(trimmed);
      setAnswer(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to answer question");
    } finally {
      setAsking(false);
    }
  };

  const handleWatch = async (symbol: string) => {
    const instId = `NSE:${symbol}`;
    try {
      const wls = await quantEdgeApi.listWatchlists();
      const target = wls.watchlists[0];
      if (!target) {
        toast.error("Create a watchlist first in /watchlists");
        return;
      }
      await quantEdgeApi.addWatchlistSymbol(target.id, instId);
      toast.success(`Added ${instId} to "${target.name}"`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : `Could not add ${instId}`);
    }
  };

  const regimeTone =
    regime?.regime === "LOW_VOL_TREND"
      ? "positive"
      : regime?.regime === "RISK_OFF_DRAWDOWN"
        ? "negative"
        : regime?.regime === "HIGH_VOL_TREND"
          ? "warning"
          : "info";

  return (
    <div className="space-y-5">
      <PageHeader
        title="Quant Intelligence"
        description="Market regime detector, strategy health & degradation monitor, NIFTY 50 quantitative anomaly screener, and zero-hallucination data-grounded research Q&A."
        badge={<StatusBadge label="v2.0 Quant Intelligence" tone="brand" dot />}
        actions={
          <Button variant="outline" size="sm" onClick={() => void loadAll()} disabled={refreshing}>
            <RefreshCw className={refreshing ? "size-3.5 animate-spin" : "size-3.5"} />
            Refresh
          </Button>
        }
      />

      {/* Data-Grounded Quant Research Assistant */}
      <Card className="border-border bg-card">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <Sparkles className="size-4 text-primary" />
                Data-Grounded Quant Research Assistant
              </CardTitle>
              <CardDescription className="text-xs">
                Deterministic answers citing official NSE CSV snapshots, regime metrics &amp; live paper ledger
              </CardDescription>
            </div>
            <StatusBadge label="Zero Hallucination · Cited Data" tone="positive" dot />
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleAsk(question);
            }}
            className="flex flex-col gap-2 sm:flex-row"
          >
            <div className="min-w-0 flex-1">
              <Label htmlFor="quant-ask-input" className="sr-only">
                Ask a quantitative research question
              </Label>
              <Input
                id="quant-ask-input"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask: Why did NIFTY 50 move today? Which stocks have unusual pre-open activity?"
                className="h-9 bg-surface-2 text-xs"
              />
            </div>
            <Button type="submit" size="sm" className="h-9 shrink-0" disabled={asking}>
              <Send className="size-3.5" />
              {asking ? "Analyzing..." : "Ask"}
            </Button>
          </form>

          <div className="flex flex-wrap gap-1.5">
            {QUICK_PROMPTS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => void handleAsk(p)}
                className="rounded-md border border-border bg-surface-2 px-2.5 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground"
              >
                {p}
              </button>
            ))}
          </div>

          {answer && (
            <div className="space-y-3 rounded-lg border border-primary/25 bg-primary/5 p-3.5 text-xs">
              <p className="leading-relaxed text-foreground">{answer.answer}</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {answer.highlights.map((h) => (
                  <div key={h.label} className="rounded-md border border-border/60 bg-card/80 px-2.5 py-2">
                    <div className="text-[10px] text-subtle uppercase">{h.label}</div>
                    <div
                      className={`mt-0.5 text-sm font-semibold num ${
                        h.tone === "positive"
                          ? "text-positive"
                          : h.tone === "negative"
                            ? "text-negative"
                            : h.tone === "warning"
                              ? "text-warning"
                              : h.tone === "info"
                                ? "text-primary"
                                : "text-foreground"
                      }`}
                    >
                      {h.value}
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/50 pt-2 text-[10px] text-subtle">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span>Sources:</span>
                  {answer.citations.map((c) => (
                    <span
                      key={c.source}
                      className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-muted-foreground"
                    >
                      {c.source} [{c.classification}]
                    </span>
                  ))}
                </div>
              </div>
              <p className="text-[10px] text-subtle">{answer.disclaimer}</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Explainable Strategy Advisor */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="eyebrow">Pick Instrument for Strategy Advice</span>
          <div className="flex flex-wrap gap-1">
            {ADVISOR_SYMBOLS.map((sym) => (
              <button
                key={sym}
                type="button"
                aria-pressed={advisorSymbol === sym}
                onClick={() => setAdvisorSymbol(sym)}
                className={
                  advisorSymbol === sym
                    ? "rounded border border-primary bg-primary/15 px-2 py-0.5 text-[11px] font-semibold text-primary"
                    : "rounded border border-border bg-surface px-2 py-0.5 text-[11px] text-muted-foreground hover:text-foreground"
                }
              >
                {sym.replace("NSE:", "")}
              </button>
            ))}
          </div>
        </div>
        <StrategyAdvisorCard instrumentId={advisorSymbol} />
      </div>

      {/* Quantitative Trade Signals (BUY / HOLD / SELL) */}
      <TradeSignalsPanel />

      {/* Market Regime Detector + Strategy Health Monitor */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Card className="border-border bg-card xl:col-span-5">
          <CardHeader className="pb-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                  <BrainCircuit className="size-4 text-primary" />
                  Market Regime Detector
                </CardTitle>
                <CardDescription className="text-xs">
                  Volatility, EMA trend spread &amp; NSE 52W breadth classifier
                </CardDescription>
              </div>
              {regime && (
                <StatusBadge
                  label={`${Math.round(regime.confidence * 100)}% conf`}
                  tone={regimeTone}
                  dot
                />
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            {regime ? (
              <>
                <div className="rounded-lg border border-border/70 bg-surface-2/50 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-foreground">{regime.label}</span>
                    <StatusBadge label={regime.regime.replaceAll("_", " ")} tone={regimeTone} />
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
                    {regime.summary}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2 num">
                  <div className="rounded border border-border/60 bg-surface-2/40 p-2.5">
                    <div className="text-[10px] text-subtle uppercase">20d / 60d Vol (Ann.)</div>
                    <div className="mt-0.5 font-semibold text-foreground">
                      {regime.metrics.vol_20d_pct.toFixed(1)}% / {regime.metrics.vol_60d_pct.toFixed(1)}%
                    </div>
                  </div>
                  <div className="rounded border border-border/60 bg-surface-2/40 p-2.5">
                    <div className="text-[10px] text-subtle uppercase">EMA 20/50 Spread</div>
                    <div
                      className={`mt-0.5 font-semibold ${
                        regime.metrics.ema_spread_pct >= 0 ? "text-positive" : "text-negative"
                      }`}
                    >
                      {regime.metrics.ema_spread_pct >= 0 ? "+" : ""}
                      {regime.metrics.ema_spread_pct.toFixed(2)}%
                    </div>
                  </div>
                  <div className="rounded border border-border/60 bg-surface-2/40 p-2.5">
                    <div className="text-[10px] text-subtle uppercase">20d Index Return</div>
                    <div
                      className={`mt-0.5 font-semibold ${
                        regime.metrics.return_20d_pct >= 0 ? "text-positive" : "text-negative"
                      }`}
                    >
                      {regime.metrics.return_20d_pct >= 0 ? "+" : ""}
                      {regime.metrics.return_20d_pct.toFixed(2)}%
                    </div>
                  </div>
                  <div className="rounded border border-border/60 bg-surface-2/40 p-2.5">
                    <div className="text-[10px] text-subtle uppercase">52W H/L · NIFTY A/D</div>
                    <div className="mt-0.5 font-semibold text-foreground">
                      {regime.metrics.breadth_hl_ratio.toFixed(2)}× ·{" "}
                      <span className="text-positive">{regime.metrics.nifty50_advances}</span>/
                      <span className="text-negative">{regime.metrics.nifty50_declines}</span>
                    </div>
                  </div>
                </div>

                <div>
                  <div className="eyebrow mb-1.5">Recommended Strategy Families</div>
                  <div className="flex flex-wrap gap-1.5">
                    {regime.recommended_families.map((fam) => (
                      <StatusBadge key={fam} label={fam} tone="info" />
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <p className="py-6 text-center text-subtle">Loading market regime...</p>
            )}
          </CardContent>
        </Card>

        <Card className="border-border bg-card xl:col-span-7">
          <CardHeader className="pb-2">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                  <ShieldCheck className="size-4 text-primary" />
                  Strategy Health &amp; Degradation Monitor
                </CardTitle>
                <CardDescription className="text-xs">
                  Composite score (0–100) from Sharpe, drawdown, profit factor &amp; regime fit
                </CardDescription>
              </div>
              {health && (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <StatusBadge label={`${health.summary.healthy} Healthy`} tone="positive" />
                  <StatusBadge label={`${health.summary.watch} Watch`} tone="warning" />
                  <StatusBadge label={`${health.summary.degraded} Degraded`} tone="negative" />
                  <StatusBadge label={`${health.summary.untested} Untested`} tone="neutral" />
                </div>
              )}
            </div>
          </CardHeader>
          <CardContent className="overflow-x-auto text-xs">
            {health && health.strategies.length > 0 ? (
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-border text-[10px] text-subtle uppercase">
                    <th className="py-1.5">Strategy</th>
                    <th className="py-1.5">Fit</th>
                    <th className="py-1.5 text-right">Score</th>
                    <th className="py-1.5 text-right">Sharpe / DD</th>
                    <th className="py-1.5 text-right">Health</th>
                    <th className="py-1.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {health.strategies.map((s) => (
                    <tr key={s.id} className="hover:bg-surface-2/40">
                      <td className="py-2 pr-2">
                        <div className="font-semibold text-foreground">{s.name}</div>
                        <div className="max-w-[230px] truncate text-[10px] text-subtle">
                          {s.alerts[0] ?? s.recommendation}
                        </div>
                      </td>
                      <td className="py-2">
                        <span className="rounded bg-surface-2 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                          {s.regime_fit}
                        </span>
                      </td>
                      <td className="py-2 text-right font-semibold num text-foreground">
                        {s.health_score !== null ? s.health_score.toFixed(0) : "—"}
                      </td>
                      <td className="py-2 text-right num text-muted-foreground">
                        {s.sharpe_ratio !== null ? s.sharpe_ratio.toFixed(2) : "—"} /{" "}
                        {s.max_drawdown !== null ? formatPercent(s.max_drawdown, { decimals: 1 }) : "—"}
                      </td>
                      <td className="py-2 text-right">
                        <StatusBadge
                          label={s.health_status}
                          tone={
                            s.health_status === "HEALTHY"
                              ? "positive"
                              : s.health_status === "WATCH"
                                ? "warning"
                                : s.health_status === "DEGRADED"
                                  ? "negative"
                                  : "neutral"
                          }
                        />
                      </td>
                      <td className="py-2 text-right">
                        <Link
                          href={
                            s.health_status === "UNTESTED"
                              ? `/backtesting?strategy=${encodeURIComponent(s.id)}`
                              : "/execution"
                          }
                          className="inline-flex items-center gap-0.5 font-medium text-primary hover:underline"
                        >
                          {s.health_status === "UNTESTED" ? "Test" : "Manage"}
                          <ArrowUpRight className="size-3" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="py-6 text-center text-subtle">No strategies found in this workspace.</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Quantitative NIFTY 50 Screener & Anomaly Scanner */}
      <Card className="border-border bg-card">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <Activity className="size-4 text-primary" />
                NIFTY 50 Quantitative Screener &amp; Anomaly Scanner
              </CardTitle>
              <CardDescription className="text-xs">
                Official NSE Market Watch + Pre-Open CSV snapshot ({screener?.as_of ?? "2026-12-29"}) ·{" "}
                {screener?.matched_count ?? 0} of {screener?.total_universe ?? 50} matched
              </CardDescription>
            </div>
            <StatusBadge label="NSE · CSV_IMPORTED" tone="info" dot />
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div
              role="group"
              aria-label="Screener preset"
              className="inline-flex min-h-9 flex-wrap items-center gap-1 rounded-lg bg-surface-2 p-1"
            >
              {(
                [
                  { id: "all", label: `All (${screener?.counts.all ?? 50})` },
                  { id: "near_52w_high", label: `Near 52W High (${screener?.counts.near_52w_high ?? 0})` },
                  { id: "near_52w_low", label: `Near 52W Low (${screener?.counts.near_52w_low ?? 0})` },
                  { id: "momentum_leaders", label: `Momentum (${screener?.counts.momentum_leaders ?? 0})` },
                  { id: "high_turnover", label: `High Turnover (${screener?.counts.high_turnover ?? 0})` },
                  { id: "unusual_activity", label: `Unusual Activity (${screener?.counts.unusual_activity ?? 0})` },
                ] as { id: ScreenerPreset; label: string }[]
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={preset === p.id}
                  onClick={() => setPreset(p.id)}
                  className={`inline-flex h-7 shrink-0 items-center rounded-md px-2 text-xs font-medium whitespace-nowrap transition-colors ${
                    preset === p.id
                      ? "bg-surface text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-52">
              <Search className="pointer-events-none absolute top-2 left-2.5 size-3.5 text-subtle" />
              <Input
                aria-label="Search screener symbols"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search symbol or tag..."
                className="h-8 bg-surface-2 pl-8 text-xs"
              />
            </div>
          </div>

          <div className="max-h-[420px] overflow-auto rounded-lg border border-border">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-surface-2 text-[10px] font-semibold text-subtle uppercase">
                <tr>
                  <th className="px-3 py-2">Symbol</th>
                  <th className="px-3 py-2 text-right">LTP (₹)</th>
                  <th className="px-3 py-2 text-right">Day %</th>
                  <th className="hidden px-3 py-2 text-right md:table-cell">30D %</th>
                  <th className="hidden px-3 py-2 text-right lg:table-cell">Dist 52W H</th>
                  <th className="px-3 py-2 text-right">Turnover (Cr)</th>
                  <th className="hidden px-3 py-2 text-right sm:table-cell">Pre-Open Gap</th>
                  <th className="hidden px-3 py-2 xl:table-cell">Anomaly Tags</th>
                  <th className="px-3 py-2 text-right">Watch</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {(screener?.stocks ?? []).length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-3 py-8 text-center text-muted-foreground">
                      {search.trim()
                        ? `No NIFTY 50 stocks match "${search.trim()}" in the selected filter.`
                        : "No stocks match the selected screener filter."}
                    </td>
                  </tr>
                ) : (
                  (screener?.stocks ?? []).map((row) => (
                  <tr key={row.symbol} className="transition-colors duration-150 hover:bg-surface-2/70">
                    <td className="px-3 py-2 font-semibold text-foreground">
                      <Link
                        href={`/markets?symbol=${encodeURIComponent(`NSE:${row.symbol}`)}`}
                        className="transition-colors hover:text-primary hover:underline"
                      >
                        {row.symbol}
                      </Link>
                    </td>
                    <td className="px-3 py-2 text-right num font-medium text-foreground">
                      {formatPrice(row.ltp, "INR")}
                    </td>
                    <td
                      className={`px-3 py-2 text-right num font-semibold ${
                        row.change_pct >= 0 ? "text-positive" : "text-negative"
                      }`}
                    >
                      {formatPercent(row.change_pct / 100)}
                    </td>
                    <td
                      className={`hidden px-3 py-2 text-right num md:table-cell ${
                        row.chng_30d_pct >= 0 ? "text-positive" : "text-negative"
                      }`}
                    >
                      {formatPercent(row.chng_30d_pct / 100)}
                    </td>
                    <td className="hidden px-3 py-2 text-right num text-muted-foreground lg:table-cell">
                      {row.dist_from_52w_high_pct.toFixed(1)}%
                    </td>
                    <td className="px-3 py-2 text-right num text-foreground">
                      ₹{row.value_cr.toFixed(1)}
                    </td>
                    <td
                      className={`hidden px-3 py-2 text-right num sm:table-cell ${
                        row.preopen_gap_pct >= 0 ? "text-positive" : "text-negative"
                      }`}
                    >
                      {row.preopen_gap_pct >= 0 ? "+" : ""}
                      {row.preopen_gap_pct.toFixed(2)}%
                    </td>
                    <td className="hidden px-3 py-2 xl:table-cell">
                      <div className="flex flex-wrap gap-1">
                        {row.anomaly_tags.slice(0, 2).map((t) => (
                          <span
                            key={t}
                            className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[9px] text-muted-foreground"
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-right">
                      <div className="inline-flex items-center justify-end gap-1">
                        <Button variant="ghost" size="xs" className="h-6 px-1.5 text-[10px] text-primary" asChild>
                          <Link href={`/execution?symbol=${encodeURIComponent(`NSE:${row.symbol}`)}`}>
                            Trade
                          </Link>
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          aria-label={`Add NSE:${row.symbol} to watchlist`}
                          onClick={() => void handleWatch(row.symbol)}
                        >
                          <Star className="size-3.5 text-subtle transition-colors hover:text-primary" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
