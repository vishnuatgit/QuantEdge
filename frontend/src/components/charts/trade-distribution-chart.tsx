"use client";

import * as React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatMoney, formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface TradeDistributionItem {
  id: string;
  entry_date: string;
  exit_date: string;
  net_pnl: number;
  return_pct: number;
  exit_reason: string;
}

interface TradeDistributionChartProps {
  trades: TradeDistributionItem[];
  className?: string;
}

export function TradeDistributionChart({ trades, className }: TradeDistributionChartProps) {
  const stats = React.useMemo(() => {
    if (trades.length === 0) return null;
    const returnsPct = trades.map((t) => t.return_pct * 100);
    const sorted = [...returnsPct].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    const median =
      sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
    const wins = trades.filter((t) => t.net_pnl > 0).length;
    const losses = trades.length - wins;
    const best = sorted[sorted.length - 1];
    const worst = sorted[0];

    // Build 10 balanced histogram bins
    const minV = Math.floor(worst);
    const maxV = Math.ceil(best);
    const span = Math.max(maxV - minV, 2);
    const numBins = Math.min(10, Math.max(4, Math.ceil(trades.length / 2)));
    const binSize = span / numBins;

    const bins = Array.from({ length: numBins }, (_, i) => {
      const lo = minV + i * binSize;
      const hi = lo + binSize;
      const midVal = (lo + hi) / 2;
      return {
        label: `${lo >= 0 ? "+" : ""}${lo.toFixed(1)}%`,
        rangeLabel: `${lo >= 0 ? "+" : ""}${lo.toFixed(1)}% to ${hi >= 0 ? "+" : ""}${hi.toFixed(1)}%`,
        midpoint: midVal,
        count: 0,
      };
    });

    for (const r of returnsPct) {
      const rawIdx = Math.floor((r - minV) / binSize);
      const idx = Math.min(numBins - 1, Math.max(0, rawIdx));
      bins[idx].count += 1;
    }

    const seq = trades.map((t, i) => ({
      index: `#${i + 1}`,
      id: t.id,
      entry_date: t.entry_date,
      exit_date: t.exit_date,
      net_pnl: t.net_pnl,
      return_pct: t.return_pct,
      exit_reason: t.exit_reason,
    }));

    return { bins, seq, wins, losses, best, worst, median };
  }, [trades]);

  if (!stats) {
    return (
      <div
        className={cn(
          "flex h-56 items-center justify-center rounded-md border border-dashed border-border bg-surface-2/30 text-xs text-muted-foreground",
          className,
        )}
      >
        No closed trades available for distribution analysis.
      </div>
    );
  }

  return (
    <div className={cn("grid grid-cols-1 gap-4 lg:grid-cols-2", className)}>
      {/* Return Distribution Histogram */}
      <Card className="border-border bg-card">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">Trade Return Distribution</CardTitle>
          <CardDescription className="flex flex-wrap gap-x-3 gap-y-1 text-xs num">
            <span className="text-positive">{stats.wins} wins</span>
            <span className="text-negative">{stats.losses} losses</span>
            <span>Median: {stats.median >= 0 ? "+" : ""}{stats.median.toFixed(2)}%</span>
            <span>Best: +{stats.best.toFixed(2)}%</span>
            <span>Worst: {stats.worst.toFixed(2)}%</span>
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.bins} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid stroke="#28364A" strokeDasharray="3 3" strokeOpacity={0.55} vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: "#93A7C0", fontSize: 10 }}
                  axisLine={{ stroke: "#28364A" }}
                  tickLine={false}
                  interval={0}
                  angle={-25}
                  textAnchor="end"
                  height={40}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: "#93A7C0", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <ReferenceLine y={0} stroke="#28364A" />
                <Tooltip
                  cursor={{ fill: "#1C2A3E", opacity: 0.45 }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const row = payload[0].payload as (typeof stats.bins)[number];
                    const pct = (row.count / trades.length) * 100;
                    return (
                      <div className="rounded-md border border-border bg-popover/95 px-2.5 py-1.5 text-xs shadow-lg num">
                        <div className="font-medium text-foreground">{row.rangeLabel}</div>
                        <div className="text-muted-foreground">
                          {row.count} trade{row.count === 1 ? "" : "s"} ({pct.toFixed(1)}%)
                        </div>
                      </div>
                    );
                  }}
                />
                <Bar dataKey="count" radius={[3, 3, 0, 0]} isAnimationActive={false}>
                  {stats.bins.map((b, i) => (
                    <Cell key={i} fill={b.midpoint >= 0 ? "#32C48D" : "#EF6464"} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* Per-Trade Net P&L Sequence */}
      <Card className="border-border bg-card">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">Per-Trade Net P&amp;L Sequence (INR)</CardTitle>
          <CardDescription className="text-xs">
            Chronological net P&amp;L per simulated trade after slippage &amp; statutory costs
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.seq} margin={{ top: 8, right: 8, left: 4, bottom: 0 }}>
                <CartesianGrid stroke="#28364A" strokeDasharray="3 3" strokeOpacity={0.55} vertical={false} />
                <XAxis
                  dataKey="index"
                  tick={{ fill: "#93A7C0", fontSize: 10 }}
                  axisLine={{ stroke: "#28364A" }}
                  tickLine={false}
                  minTickGap={16}
                />
                <YAxis
                  tickFormatter={(v: number) => formatMoney(v, { currency: "INR", compact: true, decimals: 0 })}
                  tick={{ fill: "#93A7C0", fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={60}
                />
                <ReferenceLine y={0} stroke="#8FA3BC" strokeDasharray="3 3" />
                <Tooltip
                  cursor={{ fill: "#1C2A3E", opacity: 0.45 }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const t = payload[0].payload as (typeof stats.seq)[number];
                    return (
                      <div className="rounded-md border border-border bg-popover/95 px-3 py-2 text-xs shadow-lg num">
                        <div className="font-semibold text-foreground">
                          Trade {t.index} · {t.id}
                        </div>
                        <div className="text-[11px] text-subtle">
                          {t.entry_date} → {t.exit_date}
                        </div>
                        <div className={t.net_pnl >= 0 ? "mt-1 font-semibold text-positive" : "mt-1 font-semibold text-negative"}>
                          {formatMoney(t.net_pnl, { signed: true, decimals: 0 })} ({formatPercent(t.return_pct)})
                        </div>
                        <div className="text-[10px] text-muted-foreground">Exit: {t.exit_reason}</div>
                      </div>
                    );
                  }}
                />
                <Bar dataKey="net_pnl" radius={[3, 3, 0, 0]} isAnimationActive={false}>
                  {stats.seq.map((t, i) => (
                    <Cell key={i} fill={t.net_pnl >= 0 ? "#32C48D" : "#EF6464"} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
