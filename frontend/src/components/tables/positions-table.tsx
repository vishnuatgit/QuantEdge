"use client";

import * as React from "react";
import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";

import { DataTable } from "@/components/tables/data-table";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { formatMoney, formatNumber, formatPercent, formatPrice } from "@/lib/format";
import type { Position } from "@/types";

interface PositionsTableProps {
  positions: Position[];
  onSelectPosition?: (position: Position) => void;
  compact?: boolean;
}

export function PositionsTable({ positions, onSelectPosition, compact = false }: PositionsTableProps) {
  const columns = React.useMemo<ColumnDef<Position>[]>(() => {
    const base: ColumnDef<Position>[] = [
      {
        accessorKey: "displaySymbol",
        header: "Symbol",
        cell: ({ row }) => (
          <div>
            <Link
              href={`/markets?symbol=${encodeURIComponent(row.original.symbol)}`}
              onClick={(e) => e.stopPropagation()}
              className="font-semibold text-foreground transition-colors hover:text-primary hover:underline"
            >
              {row.original.displaySymbol}
            </Link>
            <div className="max-w-[180px] truncate text-[11px] text-subtle">
              {row.original.name}
            </div>
          </div>
        ),
      },
      {
        accessorKey: "quantity",
        header: "Quantity",
        cell: ({ row }) => (
          <span className="num text-foreground">
            {formatNumber(row.original.quantity, {
              decimals: row.original.quantity < 10 ? 2 : 0,
            })}
          </span>
        ),
      },
      {
        accessorKey: "avgEntry",
        header: "Avg Entry",
        cell: ({ row }) => (
          <span className="num text-muted-foreground">
            {formatPrice(row.original.avgEntry, row.original.currency)}
          </span>
        ),
      },
      {
        accessorKey: "currentPrice",
        header: "Current Price",
        cell: ({ row }) => (
          <span className="num font-medium text-foreground">
            {formatPrice(row.original.currentPrice, row.original.currency)}
          </span>
        ),
      },
      {
        accessorKey: "marketValue",
        header: "Market Value (INR)",
        cell: ({ row }) => (
          <span className="num font-medium text-foreground">
            {formatMoney(row.original.marketValue, { currency: "INR", decimals: 0 })}
          </span>
        ),
      },
      {
        accessorKey: "unrealizedPnl",
        header: "Unrealized P&L",
        cell: ({ row }) => {
          const val = row.original.unrealizedPnl;
          return (
            <span className={`num font-medium ${val >= 0 ? "text-positive" : "text-negative"}`}>
              {formatMoney(val, { currency: "INR", decimals: 0, signed: true })}
            </span>
          );
        },
      },
      {
        accessorKey: "unrealizedPnlPct",
        header: "Return %",
        cell: ({ row }) => {
          const pct = row.original.unrealizedPnlPct;
          return (
            <StatusBadge
              label={formatPercent(pct)}
              tone={pct >= 0 ? "positive" : "negative"}
              className="num"
            />
          );
        },
      },
    ];

    if (!compact) {
      base.push(
        {
          accessorKey: "strategyName",
          header: "Associated Strategy",
          cell: ({ row }) => (
            <span className="rounded bg-surface-2 px-2 py-0.5 text-[11px] text-muted-foreground">
              {row.original.strategyName}
            </span>
          ),
        },
        {
          id: "actions",
          header: "Action",
          cell: ({ row }) => (
            <Button
              variant="outline"
              size="xs"
              asChild
              onClick={(e) => e.stopPropagation()}
            >
              <Link
                href={`/execution?symbol=${encodeURIComponent(row.original.symbol)}&side=SELL`}
              >
                Trade
              </Link>
            </Button>
          ),
        },
      );
    }

    return base;
  }, [compact]);

  return (
    <DataTable
      columns={columns}
      data={positions}
      initialSorting={[{ id: "marketValue", desc: true }]}
      onRowClick={onSelectPosition}
      emptyTitle="No matching positions"
      emptyDescription="Adjust your strategy, asset class or symbol filters."
    />
  );
}
