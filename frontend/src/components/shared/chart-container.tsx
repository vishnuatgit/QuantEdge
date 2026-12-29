"use client";

import * as React from "react";
import { EmptyState, LoadingState } from "@/components/shared/states";
import { StatusBadge } from "@/components/shared/status-badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface ChartContainerProps {
  title: string;
  description?: string;
  dateRange?: string;
  sourceLabel?: string;
  sourceTone?: "positive" | "warning" | "info" | "neutral" | "brand";
  legend?: React.ReactNode;
  actions?: React.ReactNode;
  isLoading?: boolean;
  isEmpty?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  className?: string;
  children: React.ReactNode;
}

/**
 * Institutional financial chart wrapper providing consistent title hierarchy,
 * visible data provenance badge, date range, inline non-hover legend, and
 * loading / empty states across all QuantEdge modules.
 */
export function ChartContainer({
  title,
  description,
  dateRange,
  sourceLabel,
  sourceTone = "neutral",
  legend,
  actions,
  isLoading = false,
  isEmpty = false,
  emptyTitle = "No chart data available",
  emptyDescription = "Adjust the date range or verify that a dataset is loaded.",
  className,
  children,
}: ChartContainerProps) {
  return (
    <Card className={cn("border-border bg-card", className)}>
      <CardHeader className="flex flex-col gap-2 pb-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle className="text-sm font-semibold text-foreground">{title}</CardTitle>
            {sourceLabel && <StatusBadge label={sourceLabel} tone={sourceTone} dot />}
            {dateRange && (
              <span className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                {dateRange}
              </span>
            )}
          </div>
          {description && <CardDescription className="text-xs">{description}</CardDescription>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </CardHeader>
      <CardContent className="space-y-2.5">
        {legend && <div className="flex flex-wrap items-center gap-4 text-[11px] text-muted-foreground">{legend}</div>}
        {isLoading ? (
          <LoadingState rows={4} className="border-0 bg-transparent p-0" />
        ) : isEmpty ? (
          <EmptyState title={emptyTitle} description={emptyDescription} className="py-12" />
        ) : (
          children
        )}
      </CardContent>
    </Card>
  );
}
