"use client";

import * as React from "react";
import {
  Area,
  AreaChart,
  Brush,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { formatDate, formatMoney, formatPercent, formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ChartPeriod, Currency, EquityPoint } from "@/types";

export const CHART_PERIODS: ChartPeriod[] = ["1D", "1W", "1M", "3M", "6M", "1Y", "ALL"];

interface EquityCurveChartProps {
  data: EquityPoint[];
  currency?: Currency;
  showBenchmark?: boolean;
  isIntraday?: boolean;
  enableZoom?: boolean;
  height?: number;
  className?: string;
}

export function EquityCurveChart({
  data,
  currency = "INR",
  showBenchmark = true,
  isIntraday = false,
  enableZoom = false,
  height = 300,
  className,
}: EquityCurveChartProps) {
  const [yMode, setYMode] = React.useState<"value" | "pct">("value");
  const firstEq = data[0]?.equity ?? 1;
  const firstBench = data[0]?.benchmark ?? 1;

  // Rebase benchmark to the starting equity of the visible window for apples-to-apples comparison
  const chartData = React.useMemo(
    () =>
      data.map((d) => {
        const rebasedBench = Math.round(firstEq * (d.benchmark / Math.max(firstBench, 1)));
        const eqPct = firstEq > 0 ? d.equity / firstEq - 1 : 0;
        const bmPct = firstBench > 0 ? d.benchmark / firstBench - 1 : 0;
        return {
          date: d.date,
          equity: d.equity,
          benchmark: rebasedBench,
          eqPct,
          bmPct,
        };
      }),
    [data, firstEq, firstBench],
  );

  const isPositive = (data[data.length - 1]?.equity ?? 0) >= firstEq;
  const strokeColor = isPositive ? "#55D6C2" : "#EF6464";
  const eqKey = yMode === "value" ? "equity" : "eqPct";
  const bmKey = yMode === "value" ? "benchmark" : "bmPct";
  const baseline = yMode === "value" ? firstEq : 0;
  const showBrush = enableZoom && chartData.length > 20;

  if (data.length === 0) {
    return (
      <div
        className={cn(
          "flex w-full items-center justify-center rounded-md border border-dashed border-border bg-surface-2/30 text-xs text-muted-foreground",
          className,
        )}
        style={{ height }}
      >
        No equity curve data available for the selected range.
      </div>
    );
  }

  return (
    <div className={cn("w-full space-y-2", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-3.5 rounded-full" style={{ backgroundColor: strokeColor }} />
            Portfolio (Simulated)
          </span>
          {showBenchmark && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0 w-3.5 border-t border-dashed border-[#7194FF]" />
              NIFTY 50 (Rebased)
            </span>
          )}
        </div>
        <div className="inline-flex rounded border border-border bg-surface-2 p-0.5">
          {(
            [
              { id: "value", label: "₹ Value" },
              { id: "pct", label: "% Return" },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setYMode(m.id)}
              className={cn(
                "rounded px-2 py-0.5 text-[10px] font-medium transition-colors",
                yMode === m.id ? "bg-card text-foreground" : "text-subtle hover:text-foreground",
              )}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      <div className="w-full" style={{ height: showBrush ? height + 26 : height }}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{ top: 8, right: 8, left: 4, bottom: showBrush ? 4 : 0 }}>
            <defs>
              <linearGradient id="qeEquityFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={strokeColor} stopOpacity={0.22} />
                <stop offset="100%" stopColor={strokeColor} stopOpacity={0.01} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="#28364A" strokeDasharray="3 3" strokeOpacity={0.55} vertical={false} />
            <XAxis
              dataKey="date"
              tickFormatter={(v: string) => (isIntraday ? formatTime(v) : formatDate(v, { style: "short" }))}
              tick={{ fill: "#93A7C0", fontSize: 11 }}
              axisLine={{ stroke: "#28364A" }}
              tickLine={false}
              minTickGap={36}
            />
            <YAxis
              tickFormatter={(v: number) =>
                yMode === "value"
                  ? formatMoney(v, { currency, compact: true, decimals: 1 })
                  : formatPercent(v, { decimals: 1 })
              }
              tick={{ fill: "#93A7C0", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              width={68}
              domain={["auto", "auto"]}
            />
            <ReferenceLine y={baseline} stroke="#8FA3BC" strokeDasharray="3 4" strokeOpacity={0.4} />
            <Tooltip
              content={({ active, payload, label }) => {
                if (!active || !payload?.length) return null;
                const row = payload[0].payload as (typeof chartData)[number];
                const alpha = row.eqPct - row.bmPct;
                return (
                  <div className="rounded-md border border-border bg-popover/95 px-3 py-2 text-xs shadow-lg">
                    <div className="mb-1.5 font-medium text-muted-foreground">
                      {isIntraday
                        ? `${formatDate(String(label))} · ${formatTime(String(label))}`
                        : formatDate(String(label))}
                    </div>
                    <div className="space-y-1 num">
                      <div className="flex items-center justify-between gap-4">
                        <span className="flex items-center gap-1.5 text-foreground">
                          <span className="size-2 rounded-full bg-primary" />
                          Portfolio (Sim)
                        </span>
                        <span className="font-semibold text-foreground">
                          {formatMoney(row.equity, { currency, decimals: 0 })}{" "}
                          <span className={row.eqPct >= 0 ? "text-positive" : "text-negative"}>
                            ({formatPercent(row.eqPct)})
                          </span>
                        </span>
                      </div>
                      {showBenchmark && (
                        <>
                          <div className="flex items-center justify-between gap-4">
                            <span className="flex items-center gap-1.5 text-muted-foreground">
                              <span className="size-2 rounded-full bg-info" />
                              NIFTY 50 (Rebased)
                            </span>
                            <span className="text-muted-foreground">
                              {formatMoney(row.benchmark, { currency, decimals: 0 })}{" "}
                              <span>({formatPercent(row.bmPct)})</span>
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-4 border-t border-border/60 pt-1">
                            <span className="text-subtle">Active Alpha</span>
                            <span className={alpha >= 0 ? "font-semibold text-positive" : "font-semibold text-negative"}>
                              {formatPercent(alpha, { decimals: 2 })} ({Math.round(alpha * 10000)} bps)
                            </span>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                );
              }}
            />
            {showBenchmark && (
              <Area
                type="monotone"
                dataKey={bmKey}
                stroke="#7194FF"
                strokeWidth={1.5}
                strokeDasharray="4 4"
                fill="none"
                dot={false}
                isAnimationActive={false}
              />
            )}
            <Area
              type="monotone"
              dataKey={eqKey}
              stroke={strokeColor}
              strokeWidth={2}
              fill="url(#qeEquityFill)"
              dot={false}
              activeDot={{ r: 4, fill: strokeColor, stroke: "#0B1220", strokeWidth: 2 }}
              isAnimationActive={false}
            />
            {showBrush && (
              <Brush
                dataKey="date"
                height={20}
                stroke="#55D6C2"
                fill="#0D1726"
                travellerWidth={8}
                tickFormatter={(v: string) => formatDate(v, { style: "short" })}
              />
            )}
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
