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

  const accentBorder =
    deltaTone === "positive"
      ? "hover:border-positive/40"
      : deltaTone === "negative"
        ? "hover:border-negative/40"
        : deltaTone === "warning"
          ? "hover:border-warning/40"
          : "hover:border-primary/40";

  return (
    <div
      className={cn(
        "qe-panel group relative flex flex-col justify-between p-4 transition-all duration-150",
        accentBorder,
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[11px] font-medium tracking-wide text-muted-foreground">
          {label}
        </span>
        {Icon && (
          <span className="flex size-7 shrink-0 items-center justify-center rounded-md border border-border/70 bg-surface-2/80 text-subtle transition-colors group-hover:border-primary/30 group-hover:text-primary">
            <Icon className="size-3.5" />
          </span>
        )}
      </div>

      <div className="mt-2.5 flex items-baseline justify-between gap-2">
        <span className="truncate text-lg font-semibold tracking-tight text-foreground num xl:text-[21px]">
          {value}
        </span>
      </div>

      {(delta || sublabel) && (
        <div className="mt-2 flex items-center justify-between gap-2 border-t border-border/50 pt-2 text-[11px]">
          {delta ? (
            <span className={cn("inline-flex items-center gap-0.5 truncate font-medium num", toneClass)}>
              {deltaTone === "positive" && <ArrowUpRight className="size-3 shrink-0" />}
              {deltaTone === "negative" && <ArrowDownRight className="size-3 shrink-0" />}
              <span className="truncate">{delta}</span>
            </span>
          ) : (
            <span />
          )}
          {sublabel && <span className="shrink-0 text-[10px] text-subtle">{sublabel}</span>}
        </div>
      )}
    </div>
  );
}
