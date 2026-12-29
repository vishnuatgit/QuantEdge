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
import { formatDate, formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";

interface DrawdownChartProps {
  data: { date: string; drawdown: number }[];
  height?: number;
  className?: string;
}

export function DrawdownChart({ data, height = 220, className }: DrawdownChartProps) {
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
    <div className={cn("w-full", className)} style={{ height }}>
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
            tickFormatter={(v: number) => `${(v * 100).toFixed(0)}%`}
            tick={{ fill: "#93A7C0", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            width={44}
            domain={["auto", 0]}
          />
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
  );
}
