import * as React from "react";
import type { LucideIcon } from "lucide-react";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";

interface MetricCardProps {
  label: string;
  value: string;
  sublabel?: string;
  delta?: string;
  deltaTone?: "positive" | "negative" | "neutral" | "warning";
  icon?: LucideIcon;
  className?: string;
}

export function MetricCard({
  label,
  value,
  sublabel,
  delta,
  deltaTone = "neutral",
  icon: Icon,
  className,
}: MetricCardProps) {
  const toneClass =
    deltaTone === "positive"
      ? "text-positive"
      : deltaTone === "negative"
        ? "text-negative"
        : deltaTone === "warning"
          ? "text-warning"
          : "text-muted-foreground";

  return (
    <div
      className={cn(
        "rounded-lg border border-border bg-card p-4 transition-colors hover:border-border/90",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">{label}</span>
        {Icon && <Icon className="size-4 text-subtle" />}
      </div>
      <div className="mt-2 flex items-baseline justify-between gap-2">
        <span className="truncate text-xl font-semibold tracking-tight text-foreground num sm:text-2xl">
          {value}
        </span>
      </div>
      {(delta || sublabel) && (
        <div className="mt-1.5 flex items-center justify-between gap-2 text-xs">
          {delta ? (
            <span className={cn("inline-flex items-center gap-0.5 font-medium num", toneClass)}>
              {deltaTone === "positive" && <ArrowUpRight className="size-3.5" />}
              {deltaTone === "negative" && <ArrowDownRight className="size-3.5" />}
              {delta}
            </span>
          ) : (
            <span />
          )}
          {sublabel && <span className="truncate text-[11px] text-subtle">{sublabel}</span>}
        </div>
      )}
    </div>
  );
}
