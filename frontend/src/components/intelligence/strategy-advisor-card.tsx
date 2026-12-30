"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Lightbulb,
  Play,
  Shield,
  Sparkles,
} from "lucide-react";

import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  quantEdgeApi,
  type StrategyRecommendationResponse,
} from "@/lib/api-client";
import { cn } from "@/lib/utils";

interface StrategyAdvisorCardProps {
  instrumentId: string;
  providerId?: string;
  onApplyStrategy?: (strategyId: string, strategyKey: string) => void;
  compact?: boolean;
}

export function StrategyAdvisorCard({
  instrumentId,
  providerId = "quantedge_sample",
  onApplyStrategy,
  compact = false,
}: StrategyAdvisorCardProps) {
  const [data, setData] = React.useState<StrategyRecommendationResponse | null>(null);
  const [selectedKey, setSelectedKey] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [retryCount, setRetryCount] = React.useState(0);

  React.useEffect(() => {
    let active = true;
    quantEdgeApi
      .getStrategyRecommendations(instrumentId, providerId)
      .then((res) => {
        if (!active) return;
        setData(res);
        setSelectedKey(res.top_pick.strategy_key);
        setError(null);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Could not load strategy recommendations.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [instrumentId, providerId, retryCount]);

  if (!data) {
    return (
      <Card className="border-primary/30 bg-card">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-sm font-semibold">
            <Lightbulb className="size-4 text-primary" />
            Strategy Advisor · Why This Strategy?
          </CardTitle>
        </CardHeader>
        <CardContent className="text-xs">
          {loading ? (
            <div className="rounded-md border border-dashed border-border bg-surface-2/30 px-4 py-5 text-muted-foreground">
              Analyzing {instrumentId} regime and ranking strategies...
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-negative/30 bg-negative/5 px-4 py-4 text-negative">
              <span>{error ?? "Strategy recommendations unavailable (backend offline)."}</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 text-[11px]"
                onClick={() => {
                  setLoading(true);
                  setError(null);
                  setRetryCount((c) => c + 1);
                }}
              >
                Retry
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    );
  }

  const activeRec =
    data.recommendations.find((r) => r.strategy_key === selectedKey) ?? data.top_pick;
  const fitTone =
    activeRec.fit_label === "BEST FIT"
      ? "positive"
      : activeRec.fit_label === "STRONG FIT"
        ? "info"
        : activeRec.fit_label === "MODERATE"
          ? "warning"
          : "negative";

  return (
    <Card className="border-primary/30 bg-card">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <Lightbulb className="size-4 text-primary" />
              Strategy Advisor · Why This Strategy?
            </CardTitle>
            <CardDescription className="text-xs">
              Data-grounded recommendation for{" "}
              <strong className="text-foreground">{data.instrument_id}</strong> under{" "}
              <strong className="text-foreground">{data.regime.label}</strong>
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge
              label={`${activeRec.fit_score}/100 · ${activeRec.fit_label}`}
              tone={fitTone}
              dot
            />
            {onApplyStrategy ? (
              <Button
                type="button"
                size="sm"
                className="h-7 text-[11px]"
                onClick={() => onApplyStrategy(activeRec.strategy_id, activeRec.strategy_key)}
              >
                <Play className="size-3" />
                Apply &amp; Backtest
              </Button>
            ) : (
              <Button size="sm" variant="outline" className="h-7 text-[11px]" asChild>
                <Link
                  href={`/backtesting?strategy=${encodeURIComponent(activeRec.strategy_id)}&symbol=${encodeURIComponent(data.instrument_id)}`}
                >
                  Backtest Pick
                  <ArrowUpRight className="size-3" />
                </Link>
              </Button>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-3 text-xs">
        {/* Interactive Strategy Picker Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {data.recommendations.map((rec) => {
            const isSel = rec.strategy_key === activeRec.strategy_key;
            return (
              <button
                key={rec.strategy_key}
                type="button"
                aria-pressed={isSel}
                onClick={() => setSelectedKey(rec.strategy_key)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors",
                  isSel
                    ? "border-primary bg-primary/15 text-foreground"
                    : "border-border bg-surface text-muted-foreground hover:border-primary/40 hover:text-foreground",
                )}
              >
                <span className="font-mono text-[10px] text-subtle">#{rec.rank}</span>
                <span>{rec.strategy_name.split(" (")[0]}</span>
                <span
                  className={cn(
                    "font-mono text-[10px] font-semibold num",
                    rec.fit_score >= 78
                      ? "text-positive"
                      : rec.fit_score >= 65
                        ? "text-info"
                        : rec.fit_score >= 50
                          ? "text-warning"
                          : "text-negative",
                  )}
                >
                  {rec.fit_score}
                </span>
              </button>
            );
          })}
        </div>

        {/* Instrument Quantitative Diagnostics */}
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 rounded-md border border-border/60 bg-surface-2/30 px-3 py-2 text-[11px] num">
            <span className="text-subtle">
              20D Vol: <strong className="text-foreground">{data.diagnostics.vol_20d_pct.toFixed(1)}%</strong>
            </span>
            <span className="text-border">•</span>
            <span className="text-subtle">
              EMA(12/26):{" "}
              <strong className={data.diagnostics.ema_spread_pct >= 0 ? "text-positive" : "text-negative"}>
                {data.diagnostics.ema_spread_pct >= 0 ? "+" : ""}
                {data.diagnostics.ema_spread_pct.toFixed(2)}%
              </strong>
            </span>
            <span className="text-border">•</span>
            <span className="text-subtle">
              RSI(14): <strong className="text-foreground">{data.diagnostics.rsi_14.toFixed(0)}</strong>
            </span>
            <span className="text-border">•</span>
            <span className="text-subtle">
              Channel Pos:{" "}
              <strong className="text-foreground">{data.diagnostics.range_position_pct.toFixed(0)}%</strong>
            </span>
            <span className="text-border">•</span>
            <span className="inline-flex items-center gap-1 rounded bg-surface px-1.5 py-0.5 text-[10px] font-semibold text-primary">
              <Sparkles className="size-2.5" />
              {data.diagnostics.behavior_label}
            </span>
          </div>
          <p className="px-1 text-[10px] text-subtle">
            Quick read: <strong>Vol</strong> = yearly price swing size · <strong>EMA</strong> = trend direction (+ up, − down) · <strong>RSI</strong> = 0–100 stretch (&lt;35 dipped, &gt;68 high) · <strong>Channel Pos</strong> = spot between 20-day low (0%) and high (100%).
          </p>
        </div>

        {/* 3-Column Explainability Breakdown */}
        <div className={cn("grid grid-cols-1 gap-3", !compact && "md:grid-cols-3")}>
          <div className="space-y-1 rounded-md border border-primary/25 bg-primary/5 p-3">
            <div className="flex items-center gap-1.5 font-semibold text-primary">
              <Lightbulb className="size-3.5" />
              Why This Strategy
            </div>
            <p className="leading-relaxed text-foreground/90">{activeRec.why_this_strategy}</p>
          </div>
          {!compact && (
            <>
              <div className="space-y-1 rounded-md border border-positive/25 bg-positive/5 p-3">
                <div className="flex items-center gap-1.5 font-semibold text-positive">
                  <CheckCircle2 className="size-3.5" />
                  When It Works Best
                </div>
                <p className="leading-relaxed text-foreground/90">{activeRec.when_it_works}</p>
              </div>
              <div className="space-y-1 rounded-md border border-warning/30 bg-warning/5 p-3">
                <div className="flex items-center gap-1.5 font-semibold text-warning">
                  <AlertTriangle className="size-3.5" />
                  When It Fails / Watch Out
                </div>
                <p className="leading-relaxed text-foreground/90">{activeRec.when_it_fails}</p>
              </div>
            </>
          )}
        </div>

        {/* Suggested Volatility-Scaled Risk Guardrails */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/60 bg-surface/60 px-3 py-2 text-[11px] num">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1 font-semibold text-foreground">
              <Shield className="size-3.5 text-primary" />
              Suggested Guardrails:
            </span>
            <span className="text-muted-foreground">
              Stop-Loss{" "}
              <strong className="text-foreground">
                {activeRec.suggested_risk_controls.stop_loss_pct.toFixed(1)}%
              </strong>
            </span>
            <span className="text-muted-foreground">
              Max Position{" "}
              <strong className="text-foreground">
                {activeRec.suggested_risk_controls.max_position_pct.toFixed(1)}%
              </strong>
            </span>
            <span className="text-muted-foreground">
              Timeframe{" "}
              <strong className="text-foreground">
                {activeRec.suggested_risk_controls.ideal_timeframe}
              </strong>
            </span>
          </div>
          <span className="rounded bg-surface-2 px-1.5 py-0.5 text-[10px] text-subtle">
            {data.data_source_type === "IMPORTED"
              ? "NSE CSV"
              : data.data_source_type === "DELAYED"
                ? "YF DELAYED"
                : "SIMULATED"}
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
