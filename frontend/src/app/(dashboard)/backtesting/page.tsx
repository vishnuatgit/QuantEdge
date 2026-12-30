"use client";

import * as React from "react";
import { Suspense } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowUpRight, Database, Download, Play, ShieldAlert } from "lucide-react";
import { toast } from "sonner";

import { DrawdownChart } from "@/components/charts/drawdown-chart";
import { EquityCurveChart } from "@/components/charts/equity-curve-chart";
import { MonthlyReturnsHeatmap } from "@/components/charts/monthly-heatmap";
import { TradeDistributionChart } from "@/components/charts/trade-distribution-chart";
import { StrategyCompareArena } from "@/components/backtesting/strategy-compare-arena";
import { StrategyAdvisorCard } from "@/components/intelligence/strategy-advisor-card";
import { PageHeader } from "@/components/layout/page-header";
import { useQuantEdge } from "@/components/providers/quantedge-store";
import { DateRangeSelector } from "@/components/shared/filter-bar";
import { ActionClarityBar, ActionHint } from "@/components/shared/action-clarity";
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
import { quantEdgeApi, type BackendBacktestResponse } from "@/lib/api-client";
import { downloadCsv } from "@/lib/csv";
import { formatDate, formatMoney, formatPercent, formatPrice, formatRatio } from "@/lib/format";

const STRATEGY_CHOICES = [
  { id: "stg-ema-crossover", key: "ema_crossover", label: "EMA Crossover (12/26)" },
  { id: "stg-rsi-mean-reversion", key: "rsi_mean_reversion", label: "RSI Mean Reversion (14)" },
  { id: "stg-bollinger-reversal", key: "bollinger_reversal", label: "Bollinger Band Reversal (20, 2σ)" },
  { id: "stg-macd-momentum", key: "macd_momentum", label: "MACD Momentum (12/26/9)" },
  { id: "stg-donchian-breakout", key: "donchian_breakout", label: "Donchian Breakout (20/10)" },
];

const INSTRUMENT_CHOICES = [
  "NSE:RELIANCE",
  "NSE:HDFCBANK",
  "NSE:ICICIBANK",
  "NSE:INFY",
  "NSE:TCS",
  "NSE:SBIN",
  "NSE:ITC",
  "NSE:LT",
  "NSE:AXISBANK",
  "NSE:BHARTIARTL",
  "NSE:TATAMOTORS",
  "NSE:MARUTI",
  "NSE:SUNPHARMA",
  "NSE:WIPRO",
  "NSE:BAJFINANCE",
  "BSE:500325",
];

function BacktestingContent() {
  const { experienceMode, activeWorkspace, activeUserId } = useQuantEdge();
  const [strategyOptions, setStrategyOptions] = React.useState(STRATEGY_CHOICES);
  const [strategyId, setStrategyId] = React.useState(STRATEGY_CHOICES[0].id);
  const [instrumentId, setInstrumentId] = React.useState("NSE:RELIANCE");
  const [providerId, setProviderId] = React.useState("quantedge_sample");
  const [startingCapital, setStartingCapital] = React.useState(1_000_000);
  const [startDate, setStartDate] = React.useState("2024-06-01");
  const [endDate, setEndDate] = React.useState("2026-12-28");
  const [timeframe, setTimeframe] = React.useState("1d");
  const [slippageBps, setSlippageBps] = React.useState(5);
  const [showAllMetrics, setShowAllMetrics] = React.useState(false);
  const queryStrategyRef = React.useRef<string | null>(null);
  const appliedQueryStrategyRef = React.useRef(false);

  const instrumentOptions = React.useMemo(() => {
    if (!instrumentId || INSTRUMENT_CHOICES.includes(instrumentId)) return INSTRUMENT_CHOICES;
    return [instrumentId, ...INSTRUMENT_CHOICES];
  }, [instrumentId]);

  const resolveStrategyChoice = React.useCallback(
    (raw: string, choices: typeof STRATEGY_CHOICES) => {
      const q = raw.trim().toLowerCase();
      if (!q) return undefined;
      return (
        choices.find((s) => s.id.toLowerCase() === q) ??
        choices.find((s) => s.key.toLowerCase() === q) ??
        choices.find((s) => s.label.toLowerCase() === q) ??
        choices.find((s) => s.id.toLowerCase().includes(q) || s.key.toLowerCase().includes(q))
      );
    },
    [],
  );

  const [result, setResult] = React.useState<BackendBacktestResponse | null>(null);
  const [running, setRunning] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const executeBacktest = React.useCallback(
    async (overrides?: {
      strategyId?: string;
      instrumentId?: string;
      providerId?: string;
      startDate?: string;
      endDate?: string;
      timeframe?: string;
    }) => {
      const nextStrategyId = overrides?.strategyId ?? strategyId;
      const nextInstrumentId = overrides?.instrumentId ?? instrumentId;
      const nextProviderId = overrides?.providerId ?? providerId;
      const nextStartDate = overrides?.startDate ?? startDate;
      const nextEndDate = overrides?.endDate ?? endDate;
      const nextTimeframe = overrides?.timeframe ?? timeframe;

      setRunning(true);
      setErrorMsg(null);
      const stg = strategyOptions.find((s) => s.id === nextStrategyId) ?? strategyOptions[0];
      try {
        const res = await quantEdgeApi.runBacktest({
          strategy_id: stg.id,
          strategy_key: stg.key,
          instrument_id: nextInstrumentId,
          provider_id: nextProviderId,
          timeframe: nextTimeframe,
          start_date: nextStartDate,
          end_date: nextEndDate,
          initial_capital: startingCapital,
          slippage_bps: slippageBps,
          benchmark_instrument_id: "NSE:NIFTY50",
          include_validation: true,
        });
        setResult(res);
        toast.success(`Backtest ${res.run_id} completed (${res.metrics.total_trades} trades)`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to run backtest";
        setErrorMsg(msg);
        toast.error(msg);
      } finally {
        setRunning(false);
      }
    },
    [strategyOptions, strategyId, instrumentId, providerId, timeframe, startDate, endDate, startingCapital, slippageBps],
  );

  const loadAuthenticNsePreset = () => {
    setProviderId("csv_imported");
    setStartDate("2019-01-01");
    setEndDate("2021-04-30");
    setTimeframe("1d");
    void executeBacktest({
      providerId: "csv_imported",
      startDate: "2019-01-01",
      endDate: "2021-04-30",
      timeframe: "1d",
    });
  };

  React.useEffect(() => {
    let active = true;
    quantEdgeApi
      .listStrategies()
      .then((res) => {
        if (!active || !res.strategies.length) return;
        const mapped = res.strategies.map((s) => ({
          id: s.id,
          key: s.strategy_key,
          label: s.name,
        }));
        setStrategyOptions(mapped);
        if (queryStrategyRef.current && !appliedQueryStrategyRef.current) {
          const match = resolveStrategyChoice(queryStrategyRef.current, mapped);
          if (match) {
            setStrategyId(match.id);
            appliedQueryStrategyRef.current = true;
            const qSym =
              typeof window !== "undefined"
                ? new URLSearchParams(window.location.search).get("symbol")
                : null;
            const cleanSym = qSym ? qSym.trim().toUpperCase() : "NSE:RELIANCE";
            const resolvedInst = cleanSym.includes(":") ? cleanSym : `NSE:${cleanSym}`;
            quantEdgeApi
              .runBacktest({
                strategy_id: match.id,
                strategy_key: match.key,
                instrument_id: resolvedInst,
                provider_id: "quantedge_sample",
                timeframe: "1d",
                start_date: "2024-06-01",
                end_date: "2026-12-28",
                initial_capital: 1_000_000,
                slippage_bps: 5,
                benchmark_instrument_id: "NSE:NIFTY50",
                include_validation: true,
              })
              .then((btRes) => {
                if (active) setResult(btRes);
              })
              .catch(() => {});
          }
        }
      })
      .catch(() => {
        // Keep built-in fallback list when offline
      });
    return () => {
      active = false;
    };
  }, [activeWorkspace.id, activeUserId, resolveStrategyChoice]);

  React.useEffect(() => {
    let active = true;
    let initStrategy = STRATEGY_CHOICES[0];
    let initInstrument = "NSE:RELIANCE";

    let syncTimer: number | undefined;
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const qStrat = params.get("strategy");
      const qSym = params.get("symbol");
      if (qStrat) {
        queryStrategyRef.current = qStrat;
        const matched = resolveStrategyChoice(qStrat, STRATEGY_CHOICES);
        if (matched) {
          initStrategy = matched;
          appliedQueryStrategyRef.current = true;
        }
      }
      if (qSym) {
        const clean = qSym.trim().toUpperCase();
        initInstrument = clean.includes(":") ? clean : `NSE:${clean}`;
      }
      if (qStrat || qSym) {
        const nextStrategyId = initStrategy.id;
        const nextInstrumentId = initInstrument;
        syncTimer = window.setTimeout(() => {
          if (qStrat && appliedQueryStrategyRef.current) setStrategyId(nextStrategyId);
          if (qSym) setInstrumentId(nextInstrumentId);
        }, 0);
      }
    }

    // If a custom strategy query param (e.g. stg-<custom>) wasn't in hardcoded choices,
    // wait for listStrategies() effect above to resolve & run it instead of racing with EMA.
    if (queryStrategyRef.current && !appliedQueryStrategyRef.current) {
      return () => {
        active = false;
        if (syncTimer !== undefined) window.clearTimeout(syncTimer);
      };
    }

    quantEdgeApi
      .runBacktest({
        strategy_id: initStrategy.id,
        strategy_key: initStrategy.key,
        instrument_id: initInstrument,
        provider_id: "quantedge_sample",
        timeframe: "1d",
        start_date: "2024-06-01",
        end_date: "2026-12-28",
        initial_capital: 1_000_000,
        slippage_bps: 5,
        benchmark_instrument_id: "NSE:NIFTY50",
        include_validation: true,
      })
      .then((res) => {
        if (active) setResult(res);
      })
      .catch((err) => {
        if (active) setErrorMsg(err instanceof Error ? err.message : "Backend offline");
      });
    return () => {
      active = false;
      if (syncTimer !== undefined) window.clearTimeout(syncTimer);
    };
  }, [resolveStrategyChoice]);

  const exportTrades = () => {
    if (!result) return;
    downloadCsv(
      `quantedge-backtest-${result.run_id}.csv`,
      result.trades.map((t) => ({
        TradeID: t.id,
        Side: t.side,
        EntryDate: t.entry_date,
        ExitDate: t.exit_date,
        EntryPrice: t.entry_price,
        ExitPrice: t.exit_price,
        Quantity: t.quantity,
        GrossPnL: t.gross_pnl,
        Costs: t.costs,
        NetPnL: t.net_pnl,
        ReturnPct: (t.return_pct * 100).toFixed(2),
        ExitReason: t.exit_reason,
      })),
    );
    toast.info("Exported backtest trade log CSV");
  };

  const m = result?.metrics;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Backtesting Studio"
        description="Event-driven Python backtesting engine with next-bar-open fills, Indian statutory costs, IS/OOS split, walk-forward validation and Monte Carlo simulation."
        badge={
          <StatusBadge
            label={result ? `${result.data_source_type} · ${result.run_id}` : "Event-Driven Engine"}
            tone={result?.data_source_type === "IMPORTED" ? "positive" : "warning"}
            dot
          />
        }
        actions={
          <>
            <ActionHint tip="Switches to 2016–2021 Kaggle NSE split-adjusted daily bars (IMPORTED). Click Run Backtest after switching.">
              <Button variant="outline" size="sm" onClick={loadAuthenticNsePreset}>
                <Database className="size-3.5 text-positive" />
                Use Real NSE Data (2016–2021)
              </Button>
            </ActionHint>
            <ActionHint tip="Opens Execution Center with this exact instrument pre-selected on the virtual ₹10L paper ticket.">
              <Button variant="outline" size="sm" asChild>
                <Link href={`/execution?symbol=${encodeURIComponent(instrumentId)}`}>
                  Paper Trade
                  <ArrowUpRight className="size-3.5" />
                </Link>
              </Button>
            </ActionHint>
            <ActionHint tip="Downloads every simulated trade (entry, exit, slippage, NSE taxes, net P&L) as a CSV file.">
              <Button variant="outline" size="sm" onClick={exportTrades} disabled={!result}>
                <Download className="size-3.5" />
                Export CSV
              </Button>
            </ActionHint>
            <ActionHint tip="Runs chronological next-bar-open backtest with brokerage/STT/GST, IS/OOS split & 300-run Monte Carlo.">
              <Button size="sm" onClick={() => void executeBacktest()} disabled={running}>
                <Play className="size-3.5" />
                {running ? "Computing..." : "Run Backtest"}
              </Button>
            </ActionHint>
          </>
        }
      />

      <ActionClarityBar
        dataLabel={
          providerId === "csv_imported"
            ? "Real NSE 2016–2021 (IMPORTED · 19,770 bars)"
            : providerId === "yahoo_finance"
              ? "Yahoo Finance NSE/BSE (~15m DELAYED)"
              : providerId === "eod_bhavcopy"
                ? "Official EOD Bhavcopy (END_OF_DAY)"
                : "Sample Dataset (SIMULATED)"
        }
        dataTone={
          providerId === "csv_imported"
            ? "positive"
            : providerId === "yahoo_finance" || providerId === "eod_bhavcopy"
              ? "info"
              : "warning"
        }
        items={[
          { action: "Auto-Fill Preset", outcome: "Pre-fills strategy, NSE stock & dates" },
          { action: "Run Backtest", outcome: "Next-bar-open fills + NSE taxes, IS/OOS & Monte Carlo, saved to Experiments" },
          { action: "Paper Trade", outcome: "Opens Execution Center pre-filled with this symbol" },
        ]}
      />

      {errorMsg && (
        <div className="flex items-start gap-2.5 rounded-lg border border-negative/40 bg-negative/10 px-3.5 py-2.5 text-xs">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-negative" />
          <div>
            <div className="font-semibold text-foreground">Data or Execution Unavailable</div>
            <p className="mt-0.5 text-muted-foreground">{errorMsg}</p>
          </div>
        </div>
      )}

      {/* Configuration */}
      <Card className="border-border bg-card">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold">Backtest Configuration</CardTitle>
          <CardDescription className="text-xs">
            Execution convention: signal at bar close → filled at next bar open + slippage + NSE/BSE
            statutory costs
          </CardDescription>
          <div className="flex flex-wrap items-center gap-1.5 pt-2">
            <span className="eyebrow mr-1">Auto-Fill Presets</span>
            {[
              {
                label: "Yahoo Live-Delayed · RELIANCE (2Y)",
                providerId: "yahoo_finance",
                instrumentId: "NSE:RELIANCE",
                strategyId: "stg-ema-crossover",
                startDate: "2024-06-01",
                endDate: new Date().toISOString().slice(0, 10),
              },
              {
                label: "Real NSE · RELIANCE EMA",
                providerId: "csv_imported",
                instrumentId: "NSE:RELIANCE",
                strategyId: "stg-ema-crossover",
                startDate: "2019-01-01",
                endDate: "2021-04-30",
              },
              {
                label: "Real NSE · INFY RSI",
                providerId: "csv_imported",
                instrumentId: "NSE:INFY",
                strategyId: "stg-rsi-mean-reversion",
                startDate: "2019-01-01",
                endDate: "2021-04-30",
              },
              {
                label: "Real NSE · TCS Donchian",
                providerId: "csv_imported",
                instrumentId: "NSE:TCS",
                strategyId: "stg-donchian-breakout",
                startDate: "2018-01-01",
                endDate: "2021-04-30",
              },
              {
                label: "Sample · 1Y MACD",
                providerId: "quantedge_sample",
                instrumentId: "NSE:RELIANCE",
                strategyId: "stg-macd-momentum",
                startDate: "2025-12-28",
                endDate: "2026-12-28",
              },
              {
                label: "Real NSE · HDFCBANK MACD",
                providerId: "csv_imported",
                instrumentId: "NSE:HDFCBANK",
                strategyId: "stg-macd-momentum",
                startDate: "2019-01-01",
                endDate: "2021-04-30",
              },
            ].map((preset) => {
              const isActive =
                providerId === preset.providerId &&
                instrumentId === preset.instrumentId &&
                strategyId === preset.strategyId &&
                startDate === preset.startDate &&
                endDate === preset.endDate;
              return (
                <button
                  key={preset.label}
                  type="button"
                  disabled={running}
                  onClick={() => {
                    setProviderId(preset.providerId);
                    setInstrumentId(preset.instrumentId);
                    setStrategyId(preset.strategyId);
                    setStartDate(preset.startDate);
                    setEndDate(preset.endDate);
                    setTimeframe("1d");
                    void executeBacktest({
                      providerId: preset.providerId,
                      instrumentId: preset.instrumentId,
                      strategyId: preset.strategyId,
                      startDate: preset.startDate,
                      endDate: preset.endDate,
                      timeframe: "1d",
                    });
                  }}
                  className={
                    isActive
                      ? "cursor-pointer rounded-md border border-primary/55 bg-primary/15 px-2.5 py-1 text-[11px] font-semibold text-primary transition-all active:scale-95 disabled:opacity-60"
                      : "cursor-pointer rounded-md border border-border bg-surface-2 px-2.5 py-1 text-[11px] font-medium text-muted-foreground transition-all hover:border-primary/50 hover:bg-elevated hover:text-foreground active:scale-95 disabled:opacity-60"
                  }
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1.5">
            <Label className="text-xs">Strategy</Label>
            <Select value={strategyId} onValueChange={setStrategyId}>
              <SelectTrigger aria-label="Backtest strategy" className="h-8 bg-surface-2 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {strategyOptions.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">Instrument (NSE / BSE)</Label>
            <Select value={instrumentId} onValueChange={setInstrumentId}>
              <SelectTrigger aria-label="Backtest instrument" className="h-8 bg-surface-2 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {instrumentOptions.map((sym) => (
                  <SelectItem key={sym} value={sym}>
                    {sym}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">Data Provider</Label>
            <Select value={providerId} onValueChange={setProviderId}>
              <SelectTrigger aria-label="Backtest data provider" className="h-8 bg-surface-2 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="quantedge_sample">Sample Dataset (SIMULATED)</SelectItem>
                <SelectItem value="yahoo_finance">Yahoo Finance NSE/BSE (~15m DELAYED)</SelectItem>
                <SelectItem value="csv_imported">CSV Imported (IMPORTED)</SelectItem>
                <SelectItem value="eod_bhavcopy">Official NSE/BSE EOD Bhavcopy (END_OF_DAY)</SelectItem>
                <SelectItem value="nse_official">NSE Licensed (Requires Key)</SelectItem>
                <SelectItem value="truedata">TrueData (Requires Key)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="bt-initial-capital" className="text-xs">Initial Capital (INR)</Label>
            <Input
              id="bt-initial-capital"
              type="number"
              step={100000}
              value={startingCapital}
              onChange={(e) => setStartingCapital(Math.max(50_000, Number(e.target.value) || 1_000_000))}
              className="h-8 bg-surface-2 text-xs num"
            />
            <div className="flex flex-wrap gap-1 pt-0.5">
              {[
                { label: "₹5L", value: 500_000 },
                { label: "₹10L", value: 1_000_000 },
                { label: "₹25L", value: 2_500_000 },
                { label: "₹50L", value: 5_000_000 },
              ].map((cap) => (
                <button
                  key={cap.label}
                  type="button"
                  onClick={() => setStartingCapital(cap.value)}
                  className={
                    startingCapital === cap.value
                      ? "rounded border border-primary/50 bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold text-primary num"
                      : "rounded border border-border bg-surface-2 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground hover:border-primary/40 hover:text-foreground num"
                  }
                >
                  {cap.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <Label className="text-xs">Date Range</Label>
            <DateRangeSelector
              startDate={startDate}
              endDate={endDate}
              onStartDateChange={setStartDate}
              onEndDateChange={setEndDate}
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">Timeframe</Label>
            <Select value={timeframe} onValueChange={setTimeframe}>
              <SelectTrigger aria-label="Backtest timeframe" className="h-8 bg-surface-2 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="1d">Daily (1d)</SelectItem>
                <SelectItem value="1h">1 Hour (1h)</SelectItem>
                <SelectItem value="15m">15 Min (15m)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="bt-slippage" className="text-xs">Slippage (bps)</Label>
            <Input
              id="bt-slippage"
              type="number"
              value={slippageBps}
              onChange={(e) => setSlippageBps(Math.max(0, Number(e.target.value) || 0))}
              className="h-8 bg-surface-2 text-xs num"
            />
            <p className="text-[10px] text-subtle">1 bp = 0.01% price impact per fill</p>
          </div>
        </CardContent>
      </Card>

      {/* Explainable Strategy Advisor */}
      <StrategyAdvisorCard
        instrumentId={instrumentId}
        providerId={providerId}
        onApplyStrategy={(id) => {
          setStrategyId(id);
          void executeBacktest({ strategyId: id });
        }}
      />

      {/* Overfitting & statistical warnings */}
      {result && result.warnings.length > 0 && (
        <div className="space-y-1.5 rounded-lg border border-warning/35 bg-warning/10 p-3 text-xs">
          <div className="flex items-center gap-1.5 font-semibold text-warning">
            <ShieldAlert className="size-4" />
            Statistical &amp; Overfitting Warnings
          </div>
          <ul className="list-disc space-y-0.5 pl-5 text-muted-foreground">
            {result.warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {m && result && (
        <>
          <div className="flex flex-col gap-2.5 rounded-lg border border-primary/30 bg-primary/6 px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between">
            <p className="leading-relaxed text-foreground/95">
              <strong className="font-semibold text-primary">Plain-English Summary:</strong>{" "}
              On{" "}
              <span className="font-medium">
                {result.data_source_type === "IMPORTED"
                  ? "Real NSE Kaggle"
                  : result.data_source_type === "DELAYED"
                    ? "Yahoo Finance (~15m Delayed)"
                    : "Sample"}{" "}
                data
              </span>{" "}
              ({result.equity_curve[0]?.date ?? startDate} → {result.equity_curve[result.equity_curve.length - 1]?.date ?? endDate}),{" "}
              <strong className="font-semibold">{result.strategy_name}</strong> on{" "}
              <span className="font-mono font-semibold">{result.instrument_id}</span> turned{" "}
              <span className="num font-medium">{formatMoney(m.initial_capital, { decimals: 0 })}</span>{" "}
              into{" "}
              <span className={`num font-semibold ${m.total_return >= 0 ? "text-positive" : "text-negative"}`}>
                {formatMoney(m.final_equity, { decimals: 0 })} ({formatPercent(m.total_return)})
              </span>{" "}
              across <span className="num font-medium">{m.total_trades}</span> closed trades (
              <span className="num font-medium">{formatPercent(m.win_rate, { signed: false, decimals: 1 })}</span>{" "}
              winners, worst dip{" "}
              <span className="num font-medium text-negative">{formatPercent(m.max_drawdown)}</span>) — after Indian brokerage, STT &amp; taxes.
            </p>
            <Button size="xs" variant="outline" asChild className="shrink-0 self-start sm:self-center">
              <Link href={`/execution?symbol=${encodeURIComponent(result.instrument_id)}`}>
                Next Step: Paper Trade {result.instrument_id.split(":")[1] ?? result.instrument_id}
                <ArrowUpRight className="size-3" />
              </Link>
            </Button>
          </div>

          {experienceMode === "visual" && !showAllMetrics ? (
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <MetricCard
                  label="Total Profit / Loss"
                  value={formatMoney(m.final_equity - m.initial_capital, { decimals: 0, signed: true })}
                  delta={formatPercent(m.total_return)}
                  deltaTone={m.total_return >= 0 ? "positive" : "negative"}
                  sublabel={`Final: ${formatMoney(m.final_equity, { compact: true })}`}
                  helpText="Net ₹ gained or lost after simulated Indian brokerage, STT, GST, and stamp duty."
                />
                <MetricCard
                  label="Worst Temporary Dip (Drawdown)"
                  value={formatPercent(m.max_drawdown)}
                  deltaTone="negative"
                  sublabel="Smaller dip = smoother ride"
                  helpText="The biggest peak-to-bottom fall your account experienced during the test."
                />
                <MetricCard
                  label="Winning Trades"
                  value={formatPercent(m.win_rate, { signed: false, decimals: 1 })}
                  sublabel={`${m.total_trades} total simulated trades`}
                  helpText="Percentage of closed trades that ended profitable after all charges."
                />
                <MetricCard
                  label="Risk-Reward Quality (Profit Factor)"
                  value={formatRatio(m.profit_factor)}
                  deltaTone={m.profit_factor >= 1.2 ? "positive" : "neutral"}
                  sublabel="> 1.5 is strong"
                  helpText="Total ₹ won divided by total ₹ lost. Above 1.0 means profits outweighed losses."
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowAllMetrics(true)}
                  className="text-xs font-medium text-primary hover:underline"
                >
                  Show Advanced Quant Metrics (Sharpe, Sortino, Expectancy) →
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <MetricCard
                label="Total Return"
                value={formatPercent(m.total_return)}
                delta={formatMoney(m.final_equity - m.initial_capital, { decimals: 0, signed: true })}
                deltaTone={m.total_return >= 0 ? "positive" : "negative"}
                helpText="Net percentage return after simulated brokerage, STT, exchange fees, GST, and slippage."
              />
              <MetricCard
                label="CAGR"
                value={formatPercent(m.cagr)}
                sublabel="Annualised"
                helpText="Compound Annual Growth Rate: the smoothed yearly return over the tested period."
              />
              <MetricCard
                label="Sharpe / Sortino"
                value={`${formatRatio(m.sharpe_ratio)} / ${formatRatio(m.sortino_ratio)}`}
                sublabel={`Vol ${formatPercent(m.annualized_volatility, { signed: false, decimals: 1 })}`}
                helpText="Risk-adjusted return vs. India's 6.5% risk-free rate. Sortino only penalizes downside swings."
              />
              <MetricCard
                label="Max Drawdown"
                value={formatPercent(m.max_drawdown)}
                deltaTone="negative"
                sublabel={`Exposure ${formatPercent(m.exposure, { signed: false, decimals: 0 })}`}
                helpText="Worst peak-to-trough drop in account value during the test. Lower is safer."
              />
              <MetricCard
                label="Win Rate"
                value={formatPercent(m.win_rate, { signed: false, decimals: 1 })}
                sublabel={`${m.total_trades} closed trades`}
                helpText="Percentage of completed trades that ended in net profit after trading costs."
              />
              <MetricCard
                label="Profit Factor"
                value={formatRatio(m.profit_factor)}
                sublabel="Gross P / L"
                helpText="Gross profit divided by gross loss. Above 1.5 indicates a healthy edge."
              />
              <MetricCard
                label="Expectancy / Trade"
                value={formatMoney(m.expectancy, { decimals: 0, signed: true })}
                sublabel={`Avg hold ${m.avg_holding_period.toFixed(1)} bars`}
                helpText="Average net ₹ profit (or loss) you made per trade across the test."
              />
              <MetricCard
                label="Avg Win / Loss"
                value={`${formatMoney(m.avg_winning_trade, { compact: true })}`}
                sublabel={`Loss ${formatMoney(m.avg_losing_trade, { compact: true })}`}
                helpText="Average ₹ size of a winning trade compared against an average losing trade."
              />
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            <Card className="border-border bg-card xl:col-span-7">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold">Equity Curve vs NIFTY 50</CardTitle>
                <CardDescription className="text-xs">{result.statistical_disclaimer}</CardDescription>
              </CardHeader>
              <CardContent>
                <EquityCurveChart data={result.equity_curve} currency="INR" showBenchmark enableZoom height={290} />
              </CardContent>
            </Card>

            <Card className="border-border bg-card xl:col-span-5">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold">Underwater Drawdown</CardTitle>
                <CardDescription className="text-xs">{result.execution_convention}</CardDescription>
              </CardHeader>
              <CardContent>
                <DrawdownChart
                  data={result.equity_curve.map((pt) => ({ date: pt.date, drawdown: pt.drawdown }))}
                  height={270}
                />
              </CardContent>
            </Card>
          </div>

          <Tabs defaultValue="validation" className="space-y-3">
            <TabsList className="flex-wrap bg-surface-2">
              <TabsTrigger value="validation" className="text-xs">
                IS/OOS, Walk-Forward &amp; Monte Carlo
              </TabsTrigger>
              <TabsTrigger value="arena" className="text-xs">
                Strategy Arena (5× Compare)
              </TabsTrigger>
              <TabsTrigger value="distribution" className="text-xs">
                Trade Distribution
              </TabsTrigger>
              <TabsTrigger value="trades" className="text-xs">
                Trade Log ({result.trades.length})
              </TabsTrigger>
              <TabsTrigger value="monthly" className="text-xs">
                Monthly Heatmap
              </TabsTrigger>
            </TabsList>

            <TabsContent value="arena">
              <StrategyCompareArena
                instrumentId={instrumentId}
                providerId={providerId}
                startDate={startDate}
                endDate={endDate}
                initialCapital={startingCapital}
                slippageBps={slippageBps}
                onInspectStrategy={(strategyKey) => {
                  const found = strategyOptions.find((s) => s.key === strategyKey);
                  if (found) {
                    setStrategyId(found.id);
                    void executeBacktest({ strategyId: found.id });
                  }
                }}
              />
            </TabsContent>

            <TabsContent value="distribution">
              <TradeDistributionChart trades={result.trades} />
            </TabsContent>

            <TabsContent value="validation" className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <Card className="border-border bg-card">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-semibold">In-Sample vs Out-of-Sample (70/30)</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  {result.validation.in_sample && result.validation.out_of_sample ? (
                    <div className="grid grid-cols-2 gap-3">
                      <div className="rounded-md border border-border bg-surface-2/50 p-3">
                        <div className="eyebrow">In-Sample (70%)</div>
                        <div className="mt-1 text-base font-semibold num">
                          {formatPercent(result.validation.in_sample.total_return)}
                        </div>
                        <div className="text-[11px] text-subtle">
                          Sharpe {formatRatio(result.validation.in_sample.sharpe_ratio)} ·{" "}
                          {result.validation.in_sample.trades} trades
                        </div>
                      </div>
                      <div className="rounded-md border border-border bg-surface-2/50 p-3">
                        <div className="eyebrow">Out-of-Sample (30%)</div>
                        <div className="mt-1 text-base font-semibold num">
                          {formatPercent(result.validation.out_of_sample.total_return)}
                        </div>
                        <div className="text-[11px] text-subtle">
                          Sharpe {formatRatio(result.validation.out_of_sample.sharpe_ratio)} ·{" "}
                          {result.validation.out_of_sample.trades} trades
                        </div>
                      </div>
                    </div>
                  ) : (
                    <p className="text-subtle">Select a longer date range (&ge; 90 bars) for IS/OOS split.</p>
                  )}

                  {result.validation.monte_carlo && (
                    <div className="rounded-md border border-border bg-surface-2/40 p-3 space-y-1">
                      <div className="font-semibold text-foreground">
                        Monte Carlo Trade Resampling ({result.validation.monte_carlo.simulations} runs)
                      </div>
                      <div className="grid grid-cols-3 gap-2 pt-1 num">
                        <div>
                          <span className="text-subtle">5th %ile:</span>{" "}
                          <strong>{formatMoney(result.validation.monte_carlo.p5_final_equity, { compact: true })}</strong>
                        </div>
                        <div>
                          <span className="text-subtle">Median:</span>{" "}
                          <strong>{formatMoney(result.validation.monte_carlo.p50_final_equity, { compact: true })}</strong>
                        </div>
                        <div>
                          <span className="text-subtle">95th %ile:</span>{" "}
                          <strong>{formatMoney(result.validation.monte_carlo.p95_final_equity, { compact: true })}</strong>
                        </div>
                      </div>
                      <p className="text-[11px] text-subtle">{result.validation.monte_carlo.note}</p>
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card className="border-border bg-card">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-semibold">Walk-Forward &amp; Parameter Sensitivity</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  {result.validation.walk_forward && (
                    <div className="space-y-1.5">
                      <div className="eyebrow">3-Fold Walk-Forward</div>
                      {result.validation.walk_forward.map((f) => (
                        <div
                          key={f.fold}
                          className="flex items-center justify-between rounded border border-border/60 bg-surface-2/40 px-2.5 py-1.5 num"
                        >
                          <span>
                            Fold {f.fold} ({f.start_date} → {f.end_date})
                          </span>
                          <span className={f.total_return >= 0 ? "text-positive font-medium" : "text-negative font-medium"}>
                            {formatPercent(f.total_return)} · Sharpe {formatRatio(f.sharpe_ratio)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  {result.validation.parameter_sensitivity && (
                    <div className="space-y-1.5">
                      <div className="eyebrow">Parameter Sensitivity</div>
                      {result.validation.parameter_sensitivity.map((s) => (
                        <div
                          key={s.label}
                          className="flex items-center justify-between rounded border border-border/60 bg-surface-2/40 px-2.5 py-1.5 num"
                        >
                          <span className="font-medium text-foreground">{s.label}</span>
                          <span>
                            {formatPercent(s.total_return)} · Sharpe {formatRatio(s.sharpe_ratio)} ·{" "}
                            {s.total_trades} trades
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="trades">
              <div className="overflow-x-auto rounded-lg border border-border bg-card">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-border bg-surface-2/60 text-[11px] font-semibold text-subtle uppercase">
                      <th className="px-3 py-2">ID</th>
                      <th className="px-3 py-2">Entry</th>
                      <th className="px-3 py-2">Exit</th>
                      <th className="px-3 py-2 text-right">Qty</th>
                      <th className="px-3 py-2 text-right">Entry ₹</th>
                      <th className="px-3 py-2 text-right">Exit ₹</th>
                      <th className="px-3 py-2 text-right">Costs ₹</th>
                      <th className="px-3 py-2 text-right">Net P&amp;L ₹</th>
                      <th className="px-3 py-2 text-right">Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {result.trades.map((t) => (
                      <tr key={t.id} className="hover:bg-surface-2/40">
                        <td className="px-3 py-2 font-mono text-[11px]">{t.id}</td>
                        <td className="px-3 py-2 text-subtle num">{formatDate(t.entry_date)}</td>
                        <td className="px-3 py-2 text-subtle num">{formatDate(t.exit_date)}</td>
                        <td className="px-3 py-2 text-right num">{t.quantity}</td>
                        <td className="px-3 py-2 text-right num">{formatPrice(t.entry_price, "INR")}</td>
                        <td className="px-3 py-2 text-right num">{formatPrice(t.exit_price, "INR")}</td>
                        <td className="px-3 py-2 text-right text-subtle num">{formatPrice(t.costs, "INR")}</td>
                        <td
                          className={`px-3 py-2 text-right font-semibold num ${
                            t.net_pnl >= 0 ? "text-positive" : "text-negative"
                          }`}
                        >
                          {formatMoney(t.net_pnl, { decimals: 2, signed: true })}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <StatusBadge label={t.exit_reason} tone="neutral" />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </TabsContent>

            <TabsContent value="monthly">
              <Card className="border-border bg-card">
                <CardContent className="pt-4">
                  <MonthlyReturnsHeatmap data={result.monthly_returns} />
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </>
      )}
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
