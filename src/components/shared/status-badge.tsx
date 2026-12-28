import * as React from "react";
import { cn } from "@/lib/utils";

export type StatusTone = "positive" | "negative" | "warning" | "info" | "neutral" | "brand";

const TONE_CLASSES: Record<StatusTone, string> = {
  positive: "border-positive/30 bg-positive/12 text-positive",
  negative: "border-negative/30 bg-negative/12 text-negative",
  warning: "border-warning/30 bg-warning/12 text-warning",
  info: "border-info/30 bg-info/12 text-info",
  brand: "border-primary/30 bg-primary/12 text-primary",
  neutral: "border-border bg-surface-2 text-muted-foreground",
};

const DOT_CLASSES: Record<StatusTone, string> = {
  positive: "bg-positive",
  negative: "bg-negative",
  warning: "bg-warning",
  info: "bg-info",
  brand: "bg-primary",
  neutral: "bg-subtle",
};

interface StatusBadgeProps {
  label: string;
  tone?: StatusTone;
  dot?: boolean;
  className?: string;
}

export function StatusBadge({ label, tone = "neutral", dot = false, className }: StatusBadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap",
        TONE_CLASSES[tone],
        className,
      )}
    >
      {dot && <span className={cn("size-1.5 shrink-0 rounded-full", DOT_CLASSES[tone])} />}
      {label}
    </span>
  );
}
