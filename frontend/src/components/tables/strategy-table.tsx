"use client";

import * as React from "react";
import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { Pause, Play, SlidersHorizontal } from "lucide-react";

import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { DataTable } from "@/components/tables/data-table";
import { Button } from "@/components/ui/button";
import { formatDate, formatPercent, formatRatio } from "@/lib/format";
import type { Strategy, StrategyStatus } from "@/types";

const STATUS_TONE: Record<StrategyStatus, StatusTone> = {
  active: "positive",
  paused: "warning",
  backtesting: "info",
  draft: "neutral",
  archived: "neutral",
};

interface StrategyTableProps {
  strategies: Strategy[];
  onToggleStatus?: (strategy: Strategy) => void;
}

export function StrategyTable({ strategies, onToggleStatus }: StrategyTableProps) {
  const columns = React.useMemo<ColumnDef<Strategy>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Strategy",
        cell: ({ row }) => (
          <div className="max-w-[260px]">
            <div className="flex items-center gap-1.5 font-semibold text-foreground">
              <span className="truncate">{row.original.name}</span>
              {row.original.isUserCreated && (
                <span className="rounded bg-primary/15 px-1.5 py-0.5 text-[9px] font-semibold text-primary uppercase">
                  Custom
                </span>
              )}
            </div>
            <div className="truncate text-[11px] text-subtle">{row.original.universe}</div>
          </div>
        ),
      },
      {
        accessorKey: "category",
        header: "Category",
        cell: ({ row }) => (
          <span className="rounded bg-surface-2 px-2 py-0.5 text-[11px] text-muted-foreground">
            {row.original.category}
          </span>
        ),
      },
      {
        accessorKey: "timeframe",
        header: "Timeframe",
        cell: ({ row }) => (
          <span className="font-mono text-xs text-foreground">{row.original.timeframe}</span>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => (
          <StatusBadge
            label={row.original.status.charAt(0).toUpperCase() + row.original.status.slice(1)}
            tone={STATUS_TONE[row.original.status]}
            dot
          />
        ),
      },
      {
        accessorKey: "simulatedReturn",
        header: "Sim. Return",
        cell: ({ row }) => (
          <span
            className={`num font-semibold ${
              row.original.simulatedReturn >= 0 ? "text-positive" : "text-negative"
            }`}
          >
            {formatPercent(row.original.simulatedReturn)}
          </span>
        ),
      },
      {
        accessorKey: "sharpe",
        header: "Sharpe",
        cell: ({ row }) => <span className="num text-foreground">{formatRatio(row.original.sharpe)}</span>,
      },
      {
        accessorKey: "maxDrawdown",
        header: "Max DD",
        cell: ({ row }) => (
          <span className="num text-negative">{formatPercent(row.original.maxDrawdown)}</span>
        ),
      },
      {
        accessorKey: "lastModified",
        header: "Last Modified",
        cell: ({ row }) => (
          <span className="num text-subtle">{formatDate(row.original.lastModified)}</span>
        ),
      },
      {
        id: "actions",
        header: "",
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex items-center justify-end gap-1.5">
            {onToggleStatus && (
              <Button
                variant="ghost"
                size="xs"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleStatus(row.original);
                }}
                title={row.original.status === "active" ? "Pause strategy" : "Activate strategy"}
              >
                {row.original.status === "active" ? (
                  <Pause className="size-3.5 text-warning" />
                ) : (
                  <Play className="size-3.5 text-positive" />
                )}
              </Button>
            )}
            <Button variant="outline" size="xs" asChild>
              <Link href={`/backtesting?strategy=${encodeURIComponent(row.original.id)}`}>
                <SlidersHorizontal className="size-3" />
                Backtest
              </Link>
            </Button>
          </div>
        ),
      },
    ],
    [onToggleStatus],
  );

  return (
    <DataTable
      columns={columns}
      data={strategies}
      initialSorting={[{ id: "simulatedReturn", desc: true }]}
      emptyTitle="No strategies found"
      emptyDescription="Try clearing your category or status filter, or create a new strategy in Strategy Lab."
    />
  );
}
