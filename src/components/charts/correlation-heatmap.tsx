"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

interface CorrelationHeatmapProps {
  symbols: string[];
  matrix: number[][];
  className?: string;
}

function cellBg(v: number): string {
  if (v >= 0.85) return "bg-primary/40 text-foreground";
  if (v >= 0.5) return "bg-primary/25 text-foreground";
  if (v >= 0.2) return "bg-primary/12 text-foreground/90";
  if (v <= -0.4) return "bg-negative/35 text-foreground";
  if (v <= -0.15) return "bg-negative/20 text-foreground/90";
  return "bg-surface-2/80 text-muted-foreground";
}

export function CorrelationHeatmap({ symbols, matrix, className }: CorrelationHeatmapProps) {
  return (
    <div className={cn("overflow-x-auto", className)}>
      <table className="w-full border-separate border-spacing-1 text-[11px]">
        <thead>
          <tr>
            <th className="p-1 text-left font-medium text-subtle">Asset</th>
            {symbols.map((sym) => (
              <th key={sym} className="p-1 text-center font-medium text-subtle whitespace-nowrap">
                {sym.replace("-USD", "")}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {symbols.map((rowSym, i) => (
            <tr key={rowSym}>
              <td className="p-1 font-medium text-muted-foreground whitespace-nowrap">
                {rowSym.replace("-USD", "")}
              </td>
              {symbols.map((colSym, j) => {
                const v = matrix[i]?.[j] ?? 0;
                return (
                  <td
                    key={colSym}
                    title={`${rowSym} vs ${colSym}: ${v.toFixed(2)}`}
                    className={cn(
                      "rounded px-1.5 py-1.5 text-center font-mono num transition-colors",
                      i === j ? "bg-elevated text-subtle" : cellBg(v),
                    )}
                  >
                    {v.toFixed(2)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
