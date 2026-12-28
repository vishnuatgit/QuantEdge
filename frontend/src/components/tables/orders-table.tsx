"use client";

import * as React from "react";
import type { ColumnDef } from "@tanstack/react-table";

import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { DataTable } from "@/components/tables/data-table";
import { getInstrument } from "@/data/market";
import { STRATEGIES } from "@/data/mock/strategies";
import { formatDateTime, formatNumber, formatPrice } from "@/lib/format";
import type { Order, OrderStatus } from "@/types";

const STATUS_META: Record<OrderStatus, { label: string; tone: StatusTone }> = {
  open: { label: "Open", tone: "info" },
  partially_filled: { label: "Partial Fill", tone: "warning" },
  filled: { label: "Completed", tone: "positive" },
  cancelled: { label: "Cancelled", tone: "neutral" },
  rejected: { label: "Rejected", tone: "negative" },
};

const STRATEGY_NAMES = new Map(STRATEGIES.map((s) => [s.id, s.name]));

export function OrdersTable({ orders }: { orders: Order[] }) {
  const columns = React.useMemo<ColumnDef<Order>[]>(
    () => [
      {
        accessorKey: "id",
        header: "Order ID",
        cell: ({ row }) => (
          <span className="font-mono text-[11px] font-medium text-foreground">
            {row.original.id}
          </span>
        ),
      },
      {
        accessorKey: "symbol",
        header: "Instrument",
        cell: ({ row }) => {
          const inst = getInstrument(row.original.symbol);
          return (
            <div>
              <div className="font-semibold text-foreground">
                {inst?.displaySymbol ?? row.original.symbol}
              </div>
              <div className="text-[11px] text-subtle">
                {STRATEGY_NAMES.get(row.original.strategyId) ?? row.original.strategyId}
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: "side",
        header: "Side",
        cell: ({ row }) => (
          <StatusBadge
            label={row.original.side}
            tone={row.original.side === "BUY" ? "positive" : "negative"}
          />
        ),
      },
      {
        accessorKey: "type",
        header: "Order Type",
        cell: ({ row }) => (
          <span className="font-mono text-[11px] text-muted-foreground">
            {row.original.type} · {row.original.timeInForce}
          </span>
        ),
      },
      {
        accessorKey: "quantity",
        header: "Quantity",
        cell: ({ row }) => (
          <span className="num text-foreground">
            {formatNumber(row.original.filledQuantity, {
              decimals: row.original.quantity < 1 ? 2 : 0,
            })}
            {" / "}
            {formatNumber(row.original.quantity, {
              decimals: row.original.quantity < 1 ? 2 : 0,
            })}
          </span>
        ),
      },
      {
        accessorKey: "price",
        header: "Price",
        cell: ({ row }) => {
          const inst = getInstrument(row.original.symbol);
          return (
            <span className="num font-medium text-foreground">
              {formatPrice(row.original.avgFillPrice ?? row.original.price, inst?.currency ?? "INR")}
            </span>
          );
        },
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => {
          const meta = STATUS_META[row.original.status];
          return <StatusBadge label={meta.label} tone={meta.tone} dot />;
        },
      },
      {
        accessorKey: "timestamp",
        header: "Timestamp",
        cell: ({ row }) => (
          <span className="num text-subtle">{formatDateTime(row.original.timestamp)}</span>
        ),
      },
    ],
    [],
  );

  return (
    <DataTable
      columns={columns}
      data={orders}
      initialSorting={[{ id: "timestamp", desc: true }]}
      emptyTitle="No simulated orders"
      emptyDescription="No demonstration orders match the selected tab or search query."
    />
  );
}
