"use client";

import * as React from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ArrowDownRight, ArrowUpRight, HelpCircle } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

interface MetricCardProps {
  label: string;
  value: string;
  sublabel?: string;
  delta?: string;
  deltaTone?: "positive" | "negative" | "neutral" | "warning";
  icon?: LucideIcon;
  href?: string;
  helpText?: string;
  className?: string;
}

export function MetricCard({
  label,
  value,
  sublabel,
  delta,
  deltaTone = "neutral",
  icon: Icon,
  href,
  helpText,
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

  const card = (
    <div
      className={cn(
        "qe-panel group relative flex h-full flex-col justify-between rounded-xl p-5 transition-all duration-200 ease-out hover:bg-surface/95",
        accentBorder,
        href &&
          "cursor-pointer hover:-translate-y-0.5 hover:shadow-[0_10px_24px_-14px_rgba(0,0,0,0.65)] active:translate-y-0 active:scale-[0.99]",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex min-w-0 items-center gap-1 text-xs font-medium text-muted-foreground transition-colors group-hover:text-foreground">
          <span className="truncate">{label}</span>
          {helpText && (
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label={`What is ${label}?`}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                  }}
                  className="inline-flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-full text-subtle transition-colors hover:text-primary focus-visible:text-primary focus-visible:outline-none"
                >
                  <HelpCircle className="size-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="top" sideOffset={6} className="max-w-[240px]">
                {helpText}
              </TooltipContent>
            </Tooltip>
          )}
          {href && (
            <ArrowUpRight className="size-3.5 shrink-0 text-primary opacity-0 transition-all duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100" />
          )}
        </span>
        {Icon && (
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-surface-2/80 text-subtle transition-colors group-hover:border-primary/35 group-hover:text-primary">
            <Icon className="size-4" />
          </span>
        )}
      </div>

      <div className="mt-3 flex items-baseline justify-between gap-2">
        <span className="text-2xl font-semibold tracking-tight text-foreground num">
          {value}
        </span>
      </div>

      {(delta || sublabel) && (
        <div className="mt-3 flex items-center justify-between gap-2 border-t border-border/50 pt-2.5 text-xs">
          {delta ? (
            <span className={cn("inline-flex items-center gap-0.5 font-medium num", toneClass)}>
              {deltaTone === "positive" && <ArrowUpRight className="size-3.5 shrink-0" />}
              {deltaTone === "negative" && <ArrowDownRight className="size-3.5 shrink-0" />}
              <span>{delta}</span>
            </span>
          ) : (
            <span />
          )}
          {sublabel && <span className="text-[11px] text-subtle">{sublabel}</span>}
        </div>
      )}
    </div>
  );

  if (href) {
    return (
      <Link href={href} className="block h-full rounded-xl focus-visible:outline-none">
        {card}
      </Link>
    );
  }

  return card;
}
