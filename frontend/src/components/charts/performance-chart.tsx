"use client";

import * as React from "react";
import {
  Area,
  AreaChart,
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
import { formatDate, formatPercent, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Currency } from "@/types";

interface PerformanceChartProps {
  data: { label: string; value: number }[];
  variant?: "area" | "bar";
  valueFormat?: "percent" | "price" | "number";
  currency?: Currency;
  decimals?: number;
  isDateLabel?: boolean;
  height?: number;
  color?: string;
  className?: string;
}

export function PerformanceChart({
  data,
  variant = "area",
  valueFormat = "percent",
  currency = "INR",
  decimals = 2,
  isDateLabel = false,
  height = 240,
  color = "#55D6C2",
  className,
}: PerformanceChartProps) {
  const gradId = React.useId();

  const formatVal = (v: number) => {
    if (valueFormat === "percent") return formatPercent(v, { decimals: 2 });
    if (valueFormat === "price") return formatPrice(v, currency, decimals);
    return v.toFixed(decimals);
  };

  const formatTickY = (v: number) => {
    if (valueFormat === "percent") return `${(v * 100).toFixed(1)}%`;
    if (valueFormat === "price") return formatPrice(v, currency, decimals > 2 ? 2 : 0);
    return v.toFixed(1);
  };

  if (data.length === 0) {
    return (
      <div
        className={cn(
          "flex w-full items-center justify-center rounded-md border border-dashed border-border bg-surface-2/30 text-xs text-muted-foreground",
          className,
        )}
        style={{ height }}
      >
        No chart series available.
      </div>
    );
  }

  if (variant === "bar") {
    return (
      <div className={cn("w-full", className)} style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid stroke="#28364A" strokeDasharray="3 3" strokeOpacity={0.55} vertical={false} />
            <XAxis
              dataKey="label"
              tickFormatter={(v: string) => (isDateLabel ? formatDate(v, { style: "short" }) : v)}
              tick={{ fill: "#93A7C0", fontSize: 11 }}
              axisLine={{ stroke: "#28364A" }}
              tickLine={false}
              minTickGap={24}
            />
            <YAxis
              tickFormatter={formatTickY}
              tick={{ fill: "#93A7C0", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              width={52}
            />
            <ReferenceLine y={0} stroke="#8FA3BC" strokeDasharray="3 3" strokeOpacity={0.5} />
            <Tooltip
              cursor={{ fill: "#1C2A3E", opacity: 0.45 }}
              content={({ active, payload, label }) => {
                if (!active || !payload?.length) return null;
                const val = Number(payload[0].value ?? 0);
                return (
                  <div className="rounded-md border border-border bg-popover/95 px-2.5 py-1.5 text-xs shadow-lg num">
                    <div className="text-muted-foreground">
                      {isDateLabel ? formatDate(String(label)) : String(label)}
                    </div>
                    <div className={val >= 0 ? "font-semibold text-positive" : "font-semibold text-negative"}>
                      {formatVal(val)}
                    </div>
                  </div>
                );
              }}
            />
            <Bar dataKey="value" radius={[3, 3, 0, 0]} isAnimationActive={false}>
              {data.map((entry, idx) => (
                <Cell key={idx} fill={entry.value >= 0 ? "#32C48D" : "#EF6464"} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    );
  }

  return (
    <div className={cn("w-full", className)} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.22} />
              <stop offset="100%" stopColor={color} stopOpacity={0.01} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="#28364A" strokeDasharray="3 3" strokeOpacity={0.55} vertical={false} />
          <XAxis
            dataKey="label"
            tickFormatter={(v: string) => (isDateLabel ? formatDate(v, { style: "short" }) : v)}
            tick={{ fill: "#93A7C0", fontSize: 11 }}
            axisLine={{ stroke: "#28364A" }}
            tickLine={false}
            minTickGap={32}
          />
          <YAxis
            tickFormatter={formatTickY}
            tick={{ fill: "#93A7C0", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            width={64}
            domain={["auto", "auto"]}
          />
          <Tooltip
            content={({ active, payload, label }) => {
              if (!active || !payload?.length) return null;
              const val = Number(payload[0].value ?? 0);
              return (
                <div className="rounded-md border border-border bg-popover/95 px-2.5 py-1.5 text-xs shadow-lg num">
                  <div className="text-muted-foreground">
                    {isDateLabel ? formatDate(String(label)) : String(label)}
                  </div>
                  <div className="font-semibold text-foreground">{formatVal(val)}</div>
                </div>
              );
            }}
          />
          <Area
            type="monotone"
            dataKey="value"
            stroke={color}
            strokeWidth={1.8}
            fill={`url(#${gradId})`}
            dot={false}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
