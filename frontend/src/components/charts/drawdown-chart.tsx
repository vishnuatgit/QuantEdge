"use client";

import * as React from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatDate, formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";

interface DrawdownChartProps {
  data: { date: string; drawdown: number }[];
  height?: number;
  className?: string;
}

export function DrawdownChart({ data, height = 220, className }: DrawdownChartProps) {
  const trough = React.useMemo(() => {
    if (data.length === 0) return null;
    let worst = data[0];
    for (const pt of data) {
      if (pt.drawdown < worst.drawdown) worst = pt;
    }
    return worst;
  }, [data]);

  const maxAbsDd = Math.abs(trough?.drawdown ?? 0);
  const yDecimals = maxAbsDd < 0.02 ? 2 : maxAbsDd < 0.1 ? 1 : 0;

  if (data.length === 0) {
    return (
      <div
        className={cn(
          "flex w-full items-center justify-center rounded-md border border-dashed border-border bg-surface-2/30 text-xs text-muted-foreground",
          className,
        )}
        style={{ height }}
      >
        No drawdown data available.
      </div>
    );
  }

  return (
    <div className={cn("w-full space-y-1.5", className)}>
      {trough && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
          <span>
            Max Drawdown:{" "}
            <strong className="font-semibold text-negative num">
              {formatPercent(trough.drawdown)}
            </strong>
          </span>
          <span className="text-subtle">Trough: {formatDate(trough.date)}</span>
        </div>
      )}
      <div className="w-full" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="qeDdFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#EF6464" stopOpacity={0.3} />
                <stop offset="100%" stopColor="#EF6464" stopOpacity={0.04} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="#28364A" strokeDasharray="3 3" strokeOpacity={0.55} vertical={false} />
            <XAxis
              dataKey="date"
              tickFormatter={(v: string) => formatDate(v, { style: "short" })}
              tick={{ fill: "#93A7C0", fontSize: 11 }}
              axisLine={{ stroke: "#28364A" }}
              tickLine={false}
              minTickGap={40}
            />
            <YAxis
              tickFormatter={(v: number) => {
                const pct = Math.abs(v * 100) < 1e-6 ? 0 : v * 100;
                return `${pct.toFixed(yDecimals)}%`;
              }}
              tick={{ fill: "#93A7C0", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              width={52}
              domain={["auto", 0]}
            />
            {trough && trough.drawdown < 0 && (
              <ReferenceLine
                y={trough.drawdown}
                stroke="#EF6464"
                strokeDasharray="4 4"
                strokeOpacity={0.6}
              />
            )}
            <Tooltip
              content={({ active, payload, label }) => {
                if (!active || !payload?.length) return null;
                const val = Number(payload[0].value ?? 0);
                return (
                  <div className="rounded-md border border-border bg-popover/95 px-3 py-1.5 text-xs shadow-lg num">
                    <div className="text-muted-foreground">{formatDate(String(label))}</div>
                    <div className="font-semibold text-negative">
                      Drawdown: {formatPercent(val)}
                    </div>
                  </div>
                );
              }}
            />
            <Area
              type="monotone"
              dataKey="drawdown"
              stroke="#EF6464"
              strokeWidth={1.75}
              fill="url(#qeDdFill)"
              dot={false}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
