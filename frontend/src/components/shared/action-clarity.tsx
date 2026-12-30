"use client";

import * as React from "react";
import { ArrowRight, Info } from "lucide-react";

import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export interface ActionOutcome {
  action: string;
  outcome: string;
}

interface ActionClarityBarProps {
  dataLabel: string;
  dataTone?: StatusTone;
  items: ActionOutcome[];
  className?: string;
}

export function ActionClarityBar({
  dataLabel,
  dataTone = "brand",
  items,
  className,
}: ActionClarityBarProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-2.5 rounded-lg border border-border/75 bg-surface-2/40 px-3.5 py-2.5 text-xs transition-colors duration-200 hover:border-border",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
          <Info className="size-3.5 text-primary" />
          What happens when you act here
        </span>
        <StatusBadge label={dataLabel} tone={dataTone} dot />
      </div>
      <div className="flex flex-wrap gap-1.5">
        {items.map((item) => (
          <div
            key={item.action}
            className="inline-flex max-w-full flex-wrap items-center gap-1.5 rounded-md border border-border/65 bg-card/85 px-2.5 py-1 text-[11px] leading-snug transition-colors duration-150 hover:border-primary/40 hover:bg-surface-2"
          >
            <span className="font-semibold text-foreground">{item.action}</span>
            <ArrowRight className="size-3 shrink-0 text-primary" />
            <span className="text-muted-foreground">{item.outcome}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

interface ActionHintProps {
  tip: string;
  side?: "top" | "bottom" | "left" | "right";
  children: React.ReactElement;
}

export function ActionHint({ tip, side = "top", children }: ActionHintProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side={side} sideOffset={6}>
        {tip}
      </TooltipContent>
    </Tooltip>
  );
}
