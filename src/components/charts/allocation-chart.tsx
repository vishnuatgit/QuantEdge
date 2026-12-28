"use client";

import * as React from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { formatMoney, formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AllocationSlice, Currency } from "@/types";

interface AllocationChartProps {
  slices: AllocationSlice[];
  currency?: Currency;
  height?: number;
  className?: string;
}

export function AllocationChart({
  slices,
  currency = "INR",
  height = 190,
  className,
}: AllocationChartProps) {
  return (
    <div className={cn("grid grid-cols-1 items-center gap-4 sm:grid-cols-[180px_1fr]", className)}>
      <div className="mx-auto w-full max-w-[190px]" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={slices}
              dataKey="value"
              nameKey="label"
              innerRadius={54}
              outerRadius={78}
              paddingAngle={2}
              stroke="#131f30"
              strokeWidth={2}
              isAnimationActive={false}
            >
              {slices.map((s) => (
                <Cell key={s.key} fill={s.color} />
              ))}
            </Pie>
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const item = payload[0].payload as AllocationSlice;
                return (
                  <div className="rounded-md border border-border bg-popover/95 px-2.5 py-1.5 text-xs shadow-lg num">
                    <div className="font-medium text-foreground">{item.label}</div>
                    <div className="text-muted-foreground">
                      {formatMoney(item.value, { currency, compact: true })} ·{" "}
                      {formatPercent(item.weight, { signed: false, decimals: 1 })}
                    </div>
                  </div>
                );
              }}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>

      <div className="space-y-2">
        {slices.map((s) => (
          <div key={s.key} className="flex items-center justify-between gap-2 text-xs">
            <div className="flex min-w-0 items-center gap-2">
              <span className="size-2.5 shrink-0 rounded-xs" style={{ backgroundColor: s.color }} />
              <span className="truncate text-muted-foreground">{s.label}</span>
            </div>
            <div className="flex shrink-0 items-center gap-3 num">
              <span className="text-foreground font-medium">
                {formatPercent(s.weight, { signed: false, decimals: 1 })}
              </span>
              <span className="w-16 text-right text-subtle">
                {formatMoney(s.value, { currency, compact: true })}
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
