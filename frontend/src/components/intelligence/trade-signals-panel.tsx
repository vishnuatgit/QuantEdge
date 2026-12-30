"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, RefreshCw, TrendingDown, TrendingUp, Minus } from "lucide-react";

import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { quantEdgeApi, type TradeSignalsResponse } from "@/lib/api-client";
import { cn } from "@/lib/utils";

type FilterKey = "ALL" | "BUY" | "HOLD" | "SELL" | "HELD";

interface TradeSignalsPanelProps {
  compact?: boolean;
  defaultFilter?: FilterKey;
}

export function TradeSignalsPanel({
  compact = false,
  defaultFilter = "ALL",
}: TradeSignalsPanelProps) {
  const [data, setData] = React.useState<TradeSignalsResponse | null>(null);
  const [filter, setFilter] = React.useState<FilterKey>(defaultFilter);
  const [refreshing, setRefreshing] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const loadSignals = React.useCallback(async () => {
    setRefreshing(true);
    setError(null);
    try {
      const res = await quantEdgeApi.getTradeSignals("quantedge_sample");
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load trade signals.");
    } finally {
      setRefreshing(false);
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    quantEdgeApi
      .getTradeSignals("quantedge_sample")
      .then((res) => {
        if (!active) return;
        setData(res);
        setError(null);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Could not load trade signals.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered = React.useMemo(() => {
    if (!data) return [];
    const list = data.signals.filter((s) => {
      if (filter === "ALL") return true;
      if (filter === "HELD") return s.holding !== null;
      return s.action === filter;
    });
    return compact ? list.slice(0, 6) : list;
  }, [data, filter, compact]);

  if (!data) {
    return (
      <Card className="border-border bg-card">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-sm font-semibold">
            <TrendingUp className="size-4 text-primary" />
            Quantitative Trade Signals · BUY / HOLD / SELL
          </CardTitle>
        </CardHeader>
        <CardContent className="text-xs">
          {loading ? (
            <div className="flex items-center gap-2 rounded-md border border-dashed border-border bg-surface-2/30 px-4 py-6 text-muted-foreground">
              <RefreshCw className="size-3.5 animate-spin text-primary" />
              Loading quantitative trade signals...
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-negative/30 bg-negative/5 px-4 py-4 text-negative">
              <span>{error ?? "Trade signals are currently unavailable (backend offline)."}</span>
              <Button type="button" variant="outline" size="sm" className="h-7 text-[11px]" onClick={() => void loadSignals()}>
                <RefreshCw className="size-3" />
                Retry
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-border bg-card">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <TrendingUp className="size-4 text-primary" />
              Quantitative Trade Signals · BUY / HOLD / SELL
            </CardTitle>
            <CardDescription className="text-xs">
              Multi-factor EMA(12/26) + RSI(14) + MACD + 20D channel signals tailored to your ₹10L paper holdings
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusBadge label={`${data.summary.buy} BUY`} tone="positive" dot />
            <StatusBadge label={`${data.summary.hold} HOLD`} tone="warning" dot />
            <StatusBadge label={`${data.summary.sell} SELL`} tone="negative" dot />
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 px-2 text-[11px]"
              aria-label="Refresh trade signals"
              title="Refresh trade signals"
              disabled={refreshing}
              onClick={() => void loadSignals()}
            >
              <RefreshCw className={cn("size-3", refreshing && "animate-spin")} />
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-3 text-xs">
        <details className="rounded-md border border-border/70 bg-surface-2/35 px-3 py-2 text-[11px]">
          <summary className="cursor-pointer font-medium text-foreground select-none">
            New to trading? How to read these BUY / HOLD / SELL cards
          </summary>
          <ul className="mt-2 grid grid-cols-1 gap-1.5 border-t border-border/50 pt-2 text-muted-foreground sm:grid-cols-2">
            <li>
              <strong className="text-foreground">BUY / HOLD / SELL:</strong> Multi-indicator score (trend + momentum + stretch) for practice paper trading — not financial advice.
            </li>
            <li>
              <strong className="text-foreground">LTP &amp; HELD:</strong> LTP is the latest price (₹). <span className="font-mono text-primary">HELD · qty</span> shows shares you currently own.
            </li>
            <li>
              <strong className="text-foreground">Stop-Loss &amp; Target:</strong> Safety exit price to limit loss and goal price to book profit. <strong className="text-foreground">R:R</strong> is Reward ÷ Risk (e.g. 2:1).
            </li>
            <li>
              <strong className="text-foreground">RSI (0–100) &amp; EMA:</strong> RSI under 35 = sharp dip (oversold); over 68 = stretched high (overbought). Positive EMA % = uptrend.
            </li>
          </ul>
        </details>

        {/* Filter Pills */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "ALL", label: `All (${data.summary.total})` },
                { id: "BUY", label: `BUY (${data.summary.buy})` },
                { id: "HOLD", label: `HOLD (${data.summary.hold})` },
                { id: "SELL", label: `SELL (${data.summary.sell})` },
                { id: "HELD", label: `My Holdings (${data.summary.held})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                aria-pressed={filter === tab.id}
                onClick={() => setFilter(tab.id)}
                className={cn(
                  "rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors",
                  filter === tab.id
                    ? tab.id === "BUY"
                      ? "border-positive bg-positive/15 text-positive"
                      : tab.id === "SELL"
                        ? "border-negative bg-negative/15 text-negative"
                        : tab.id === "HOLD"
                          ? "border-warning bg-warning/15 text-warning"
                          : "border-primary bg-primary/15 text-primary"
                    : "border-border bg-surface text-muted-foreground hover:text-foreground",
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
          {compact && (
            <Link
              href="/portfolio#trade-signals"
              className="inline-flex items-center gap-0.5 text-[11px] font-medium text-primary hover:underline"
            >
              View all {data.summary.total} signals
              <ArrowUpRight className="size-3" />
            </Link>
          )}
        </div>

        {/* Signal Cards Grid */}
        {filtered.length === 0 ? (
          <div className="rounded-md border border-dashed border-border bg-surface-2/30 px-4 py-6 text-center text-muted-foreground">
            No NSE stocks currently match the <strong>{filter}</strong> filter.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {filtered.map((sig) => {
              const isBuy = sig.action === "BUY";
              const isSell = sig.action === "SELL";
              return (
                <div
                  key={sig.instrument_id}
                  className={cn(
                    "flex flex-col justify-between gap-2.5 rounded-lg border p-3 transition-colors",
                    isBuy
                      ? "border-positive/35 bg-positive/5"
                      : isSell
                        ? "border-negative/35 bg-negative/5"
                        : "border-border bg-surface/60",
                  )}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Link
                            href={`/markets?symbol=${encodeURIComponent(sig.instrument_id)}`}
                            className="text-sm font-semibold text-foreground hover:text-primary hover:underline"
                          >
                            {sig.symbol}
                          </Link>
                          <span className="rounded bg-surface-2 px-1 py-0 text-[9px] text-subtle">
                            {sig.price_source}
                          </span>
                          {sig.holding && (
                            <span className="rounded bg-primary/15 px-1.5 py-0.5 text-[9px] font-semibold text-primary">
                              HELD · {sig.holding.quantity}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-muted-foreground num">
                          LTP ₹{sig.last_price.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} · RSI {sig.rsi_14.toFixed(0)} · EMA {sig.ema_spread_pct >= 0 ? "+" : ""}{sig.ema_spread_pct.toFixed(2)}%
                        </div>
                      </div>

                      <div className="text-right">
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-bold tracking-wide",
                            isBuy
                              ? "bg-positive text-background"
                              : isSell
                                ? "bg-negative text-background"
                                : "bg-warning/20 text-warning",
                          )}
                        >
                          {isBuy ? (
                            <TrendingUp className="size-3" />
                          ) : isSell ? (
                            <TrendingDown className="size-3" />
                          ) : (
                            <Minus className="size-3" />
                          )}
                          {sig.action}
                        </span>
                        <div className="mt-0.5 font-mono text-[10px] text-subtle num">
                          {sig.confidence}% conf
                        </div>
                      </div>
                    </div>

                    {/* Stop-Loss / Target Strip */}
                    <div className="grid grid-cols-3 gap-1.5 rounded bg-surface/80 px-2 py-1.5 font-mono text-[10px] num">
                      <div>
                        <div className="text-subtle">Stop-Loss</div>
                        <div className="font-semibold text-negative">
                          ₹{sig.stop_loss_price.toLocaleString("en-IN", { maximumFractionDigits: 0 })}
                        </div>
                      </div>
                      <div>
                        <div className="text-subtle">Target</div>
                        <div className="font-semibold text-positive">
                          ₹{sig.target_price.toLocaleString("en-IN", { maximumFractionDigits: 0 })}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-subtle">R:R</div>
                        <div className="font-semibold text-foreground">{sig.risk_reward}:1</div>
                      </div>
                    </div>

                    {/* Why? Reasons */}
                    <ul className="space-y-0.5 text-[11px] leading-snug text-foreground/90">
                      {sig.reasons.map((r, i) => (
                        <li key={i} className="flex gap-1.5">
                          <span className="text-subtle">•</span>
                          <span>{r}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* 1-Click Actions */}
                  <div className="flex items-center gap-1.5 border-t border-border/50 pt-2">
                    {isBuy && (
                      <Button size="sm" className="h-7 flex-1 bg-positive text-[11px] text-background hover:bg-positive/90" asChild>
                        <Link href={`/execution?symbol=${encodeURIComponent(sig.instrument_id)}&side=BUY`}>
                          Paper Buy
                        </Link>
                      </Button>
                    )}
                    {isSell && (
                      <Button size="sm" className="h-7 flex-1 bg-negative text-[11px] text-background hover:bg-negative/90" asChild>
                        <Link href={`/execution?symbol=${encodeURIComponent(sig.instrument_id)}&side=SELL`}>
                          Paper Sell
                        </Link>
                      </Button>
                    )}
                    {!isBuy && !isSell && (
                      <Button size="sm" variant="outline" className="h-7 flex-1 text-[11px]" asChild>
                        <Link href={`/markets?symbol=${encodeURIComponent(sig.instrument_id)}`}>
                          Inspect Chart
                        </Link>
                      </Button>
                    )}
                    <Button size="sm" variant="outline" className="h-7 text-[11px]" asChild>
                      <Link
                        href={`/backtesting?strategy=${encodeURIComponent(sig.strategy_id)}&symbol=${encodeURIComponent(sig.instrument_id)}`}
                      >
                        Backtest
                      </Link>
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <p className="text-[10px] text-subtle">{data.disclaimer}</p>
      </CardContent>
    </Card>
  );
}
