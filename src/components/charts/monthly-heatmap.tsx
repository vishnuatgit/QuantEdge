"use client";

import * as React from "react";
import { MONTH_LABELS } from "@/lib/dates";
import { formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { MonthlyReturn } from "@/types";

interface MonthlyReturnsHeatmapProps {
  data: MonthlyReturn[];
  className?: string;
}

function heatCell(val: number): string {
  if (val >= 0.05) return "bg-positive/35 text-foreground";
  if (val >= 0.02) return "bg-positive/22 text-positive";
  if (val > 0) return "bg-positive/12 text-positive";
  if (val <= -0.05) return "bg-negative/35 text-foreground";
  if (val <= -0.02) return "bg-negative/22 text-negative";
  return "bg-negative/12 text-negative";
}

export function MonthlyReturnsHeatmap({ data, className }: MonthlyReturnsHeatmapProps) {
  const years = React.useMemo(
    () => [...new Set(data.map((d) => d.year))].sort((a, b) => b - a),
    [data],
  );
  const lookup = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const item of data) map.set(`${item.year}-${item.month}`, item.value);
    return map;
  }, [data]);

  return (
    <div className={cn("overflow-x-auto", className)}>
      <table className="w-full border-separate border-spacing-1 text-[11px]">
        <thead>
          <tr>
            <th className="px-2 py-1 text-left font-medium text-subtle">Year</th>
            {MONTH_LABELS.map((m) => (
              <th key={m} className="px-1.5 py-1 text-center font-medium text-subtle">
                {m}
              </th>
            ))}
            <th className="px-2 py-1 text-right font-medium text-subtle">YTD</th>
          </tr>
        </thead>
        <tbody>
          {years.map((year) => {
            let compounded = 1;
            let hasAny = false;
            for (let m = 0; m < 12; m++) {
              const v = lookup.get(`${year}-${m}`);
              if (v !== undefined) {
                compounded *= 1 + v;
                hasAny = true;
              }
            }
            const ytd = hasAny ? compounded - 1 : 0;
            return (
              <tr key={year}>
                <td className="px-2 py-1.5 font-semibold text-foreground num">{year}</td>
                {MONTH_LABELS.map((m, idx) => {
                  const v = lookup.get(`${year}-${idx}`);
                  return (
                    <td
                      key={m}
                      className={cn(
                        "rounded px-1.5 py-1.5 text-center font-medium num whitespace-nowrap",
                        v === undefined ? "bg-surface-2/40 text-subtle/40" : heatCell(v),
                      )}
                    >
                      {v === undefined ? "—" : formatPercent(v, { decimals: 1 })}
                    </td>
                  );
                })}
                <td
                  className={cn(
                    "px-2 py-1.5 text-right font-semibold num whitespace-nowrap",
                    ytd >= 0 ? "text-positive" : "text-negative",
                  )}
                >
                  {formatPercent(ytd, { decimals: 1 })}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
