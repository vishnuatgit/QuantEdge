"use client";

import * as React from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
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
  height?: number;
  className?: string;
}

export function EquityCurveChart({
  data,
  currency = "INR",
  showBenchmark = true,
  isIntraday = false,
  height = 300,
  className,
}: EquityCurveChartProps) {
  const firstEq = data[0]?.equity ?? 1;
  const firstBench = data[0]?.benchmark ?? 1;

  // Rebase benchmark to the starting equity of the visible window for apples-to-apples visual comparison
  const chartData = React.useMemo(
    () =>
      data.map((d) => ({
        date: d.date,
        equity: d.equity,
        benchmark: Math.round(firstEq * (d.benchmark / Math.max(firstBench, 1))),
      })),
    [data, firstEq, firstBench],
  );

  const isPositive = (data[data.length - 1]?.equity ?? 0) >= firstEq;
  const strokeColor = isPositive ? "#54d6c4" : "#f16c75";

  return (
    <div className={cn("w-full", className)} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={chartData} margin={{ top: 8, right: 8, left: 4, bottom: 0 }}>
          <defs>
            <linearGradient id="qeEquityFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={strokeColor} stopOpacity={0.22} />
              <stop offset="100%" stopColor={strokeColor} stopOpacity={0.01} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="#27364b" strokeDasharray="3 3" strokeOpacity={0.5} vertical={false} />
          <XAxis
            dataKey="date"
            tickFormatter={(v: string) => (isIntraday ? formatTime(v) : formatDate(v, { style: "short" }))}
            tick={{ fill: "#718096", fontSize: 11 }}
            axisLine={{ stroke: "#27364b" }}
            tickLine={false}
            minTickGap={36}
          />
          <YAxis
            tickFormatter={(v: number) => formatMoney(v, { currency, compact: true, decimals: 1 })}
            tick={{ fill: "#718096", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            width={68}
            domain={["auto", "auto"]}
          />
          <Tooltip
            content={({ active, payload, label }) => {
              if (!active || !payload?.length) return null;
              const eq = Number(payload.find((p) => p.dataKey === "equity")?.value ?? 0);
              const bm = Number(payload.find((p) => p.dataKey === "benchmark")?.value ?? 0);
              const eqRet = firstEq > 0 ? eq / firstEq - 1 : 0;
              const bmRet = firstEq > 0 ? bm / firstEq - 1 : 0;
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
                        {formatMoney(eq, { currency, decimals: 0 })}{" "}
                        <span className={eqRet >= 0 ? "text-positive" : "text-negative"}>
                          ({formatPercent(eqRet)})
                        </span>
                      </span>
                    </div>
                    {showBenchmark && (
                      <div className="flex items-center justify-between gap-4">
                        <span className="flex items-center gap-1.5 text-muted-foreground">
                          <span className="size-2 rounded-full bg-info" />
                          NIFTY 50 (Rebased)
                        </span>
                        <span className="text-muted-foreground">
                          {formatMoney(bm, { currency, decimals: 0 })}{" "}
                          <span>({formatPercent(bmRet)})</span>
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              );
            }}
          />
          {showBenchmark && (
            <Area
              type="monotone"
              dataKey="benchmark"
              stroke="#7194ff"
              strokeWidth={1.5}
              strokeDasharray="4 4"
              fill="none"
              dot={false}
              isAnimationActive={false}
            />
          )}
          <Area
            type="monotone"
            dataKey="equity"
            stroke={strokeColor}
            strokeWidth={2}
            fill="url(#qeEquityFill)"
            dot={false}
            activeDot={{ r: 4, fill: strokeColor, stroke: "#0b1020", strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
