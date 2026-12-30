"use client";

import * as React from "react";
import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { Download, RefreshCw, XCircle } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/layout/page-header";
import { useQuantEdge } from "@/components/providers/quantedge-store";
import { FilterBar } from "@/components/shared/filter-bar";
import { MetricCard } from "@/components/shared/metric-card";
import { EmptyState } from "@/components/shared/states";
import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { DataTable } from "@/components/tables/data-table";
import { Button } from "@/components/ui/button";
import { quantEdgeApi, type BackendOrder } from "@/lib/api-client";
import { downloadCsv } from "@/lib/csv";
import { formatDateTime, formatPrice } from "@/lib/format";

type OrderTab = "all" | "open" | "completed" | "cancelled";

const STATUS_META: Record<BackendOrder["status"], { label: string; tone: StatusTone }> = {
  OPEN: { label: "Open", tone: "info" },
  PARTIALLY_FILLED: { label: "Partial Fill", tone: "warning" },
  FILLED: { label: "Filled", tone: "positive" },
  CANCELLED: { label: "Cancelled", tone: "neutral" },
  REJECTED: { label: "Rejected", tone: "negative" },
};

export default function OrdersPage() {
  const { activeWorkspace, activeUserId, hasPermission } = useQuantEdge();
  const [orders, setOrders] = React.useState<BackendOrder[]>([]);
  const [offline, setOffline] = React.useState(false);
  const [tab, setTab] = React.useState<OrderTab>("all");
  const [search, setSearch] = React.useState("");
  const [seeding, setSeeding] = React.useState(false);

  const canOrder = hasPermission("paper:order");

  const loadOrders = React.useCallback(async () => {
    try {
      const res = await quantEdgeApi.getPaperOrders();
      setOrders(res.orders);
      setOffline(false);
    } catch {
      setOffline(true);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    quantEdgeApi
      .getPaperOrders()
      .then((res) => {
        if (!active) return;
        setOrders(res.orders);
        setOffline(false);
      })
      .catch(() => {
        if (active) setOffline(true);
      });
    return () => {
      active = false;
    };
  }, [activeWorkspace.id, activeUserId]);

  const handleCancel = React.useCallback(
    async (orderId: string) => {
      try {
        await quantEdgeApi.cancelPaperOrder(orderId);
        toast.success(`Cancelled paper order ${orderId}`);
        await loadOrders();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Failed to cancel order");
      }
    },
    [loadOrders],
  );

  const openOrders = React.useMemo(
    () => orders.filter((o) => o.status === "OPEN" || o.status === "PARTIALLY_FILLED"),
    [orders],
  );
  const completedOrders = React.useMemo(
    () => orders.filter((o) => o.status === "FILLED"),
    [orders],
  );
  const cancelledOrders = React.useMemo(
    () => orders.filter((o) => o.status === "CANCELLED" || o.status === "REJECTED"),
    [orders],
  );

  const filtered = React.useMemo(() => {
    const base =
      tab === "open"
        ? openOrders
        : tab === "completed"
          ? completedOrders
          : tab === "cancelled"
            ? cancelledOrders
            : orders;
    const q = search.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (o) =>
        o.id.toLowerCase().includes(q) ||
        o.symbol.toLowerCase().includes(q) ||
        o.order_type.toLowerCase().includes(q) ||
        o.side.toLowerCase().includes(q),
    );
  }, [tab, search, orders, openOrders, completedOrders, cancelledOrders]);

  const columns = React.useMemo<ColumnDef<BackendOrder>[]>(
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
        cell: ({ row }) => (
          <div>
            <Link
              href={`/markets?symbol=${encodeURIComponent(row.original.instrument_id)}`}
              className="font-semibold text-foreground transition-colors hover:text-primary hover:underline"
            >
              {row.original.symbol}
            </Link>
            <div className="text-[11px] text-subtle">
              {row.original.exchange} ·{" "}
              {row.original.strategy_id ? (
                <Link
                  href={`/backtesting?strategy=${encodeURIComponent(row.original.strategy_id)}&symbol=${encodeURIComponent(row.original.instrument_id)}`}
                  className="transition-colors hover:text-primary hover:underline"
                >
                  {row.original.strategy_id}
                </Link>
              ) : (
                "Manual"
              )}
            </div>
          </div>
        ),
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
        accessorKey: "order_type",
        header: "Order Type",
        cell: ({ row }) => (
          <span className="font-mono text-[11px] text-muted-foreground">{row.original.order_type}</span>
        ),
      },
      {
        accessorKey: "quantity",
        header: "Filled / Qty",
        cell: ({ row }) => (
          <span className="num text-foreground">
            {row.original.filled_quantity} / {row.original.quantity}
          </span>
        ),
      },
      {
        accessorKey: "avg_fill_price",
        header: "Price",
        cell: ({ row }) => {
          const p = row.original.avg_fill_price ?? row.original.limit_price ?? row.original.stop_price;
          return <span className="num text-foreground">{p ? formatPrice(p, "INR") : "MKT"}</span>;
        },
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => {
          const meta = STATUS_META[row.original.status];
          return (
            <div>
              <StatusBadge label={meta.label} tone={meta.tone} dot />
              {row.original.rejection_reason && (
                <div className="mt-0.5 max-w-[200px] truncate text-[10px] text-negative" title={row.original.rejection_reason}>
                  {row.original.rejection_reason}
                </div>
              )}
            </div>
          );
        },
      },
      {
        accessorKey: "created_at",
        header: "Timestamp",
        cell: ({ row }) => <span className="num text-subtle">{formatDateTime(row.original.created_at)}</span>,
      },
      {
        id: "actions",
        header: "Actions",
        cell: ({ row }) => {
          const isOpen = row.original.status === "OPEN" || row.original.status === "PARTIALLY_FILLED";
          return (
            <div className="inline-flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
              <Button variant="outline" size="xs" asChild>
                <Link href={`/execution?symbol=${encodeURIComponent(row.original.instrument_id)}`}>
                  Trade
                </Link>
              </Button>
              {isOpen && canOrder && (
                <Button
                  variant="ghost"
                  size="xs"
                  className="text-negative hover:text-negative"
                  onClick={() => void handleCancel(row.original.id)}
                >
                  <XCircle className="size-3.5" />
                  Cancel
                </Button>
              )}
            </div>
          );
        },
      },
    ],
    [canOrder, handleCancel],
  );

  const handleExport = () => {
    downloadCsv(
      `quantedge-orders-${activeWorkspace.id}.csv`,
      filtered.map((o) => ({
        OrderID: o.id,
        Instrument: o.instrument_id,
        Side: o.side,
        OrderType: o.order_type,
        Quantity: o.quantity,
        Filled: o.filled_quantity,
        AvgFillPrice: o.avg_fill_price ?? "",
        LimitPrice: o.limit_price ?? "",
        Status: o.status,
        Timestamp: o.created_at,
      })),
    );
    toast.info("Exported workspace orders CSV");
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Orders"
        description={`Workspace-scoped simulated order blotter (${activeWorkspace.name}) with live status tracking and RBAC-guarded cancellation.`}
        badge={
          <StatusBadge
            label={offline ? "Backend Offline" : "Simulated Order Blotter"}
            tone={offline ? "warning" : "brand"}
            dot
          />
        }
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => void loadOrders()}>
              <RefreshCw className="size-3.5" />
              Refresh
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={offline}
              onClick={() => {
                quantEdgeApi
                  .downloadPaperExecutionsCsv()
                  .then((fn) => toast.success(`Downloaded ${fn}`))
                  .catch((err) => toast.error(err instanceof Error ? err.message : "Export failed"));
              }}
            >
              <Download className="size-3.5" />
              Trades Statement CSV
            </Button>
            <Button variant="outline" size="sm" onClick={handleExport} disabled={filtered.length === 0}>
              <Download className="size-3.5" />
              Export CSV
            </Button>
            <Button size="sm" asChild>
              <Link href="/execution">New Paper Order</Link>
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricCard label="All Orders" value={String(orders.length)} sublabel={activeWorkspace.name} href="/execution" />
        <MetricCard label="Open / Working" value={String(openOrders.length)} sublabel="Matchable in Execution Center" href="/execution" />
        <MetricCard label="Filled" value={String(completedOrders.length)} deltaTone="positive" href="/positions" />
        <MetricCard label="Cancelled / Rejected" value={String(cancelledOrders.length)} href="/risk" />
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="group"
          aria-label="Filter orders by status"
          className="inline-flex min-h-9 flex-wrap items-center gap-1 rounded-lg bg-surface-2 p-1"
        >
          {(
            [
              { value: "all", label: `All Orders (${orders.length})` },
              { value: "open", label: `Open (${openOrders.length})` },
              { value: "completed", label: `Filled (${completedOrders.length})` },
              { value: "cancelled", label: `Cancelled / Rejected (${cancelledOrders.length})` },
            ] as { value: OrderTab; label: string }[]
          ).map((item) => {
            const active = tab === item.value;
            return (
              <button
                key={item.value}
                type="button"
                aria-pressed={active}
                onClick={() => setTab(item.value)}
                className={`inline-flex h-7 shrink-0 items-center rounded-md px-2.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  active
                    ? "bg-surface text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <FilterBar
          search={search}
          onSearchChange={setSearch}
          placeholder="Filter by order ID, symbol, side..."
        />
      </div>

      {orders.length === 0 ? (
        <EmptyState
          title="No paper orders yet"
          description="Load 3 sample NSE paper trades right now or submit custom orders in Execution Center."
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button
                size="sm"
                disabled={seeding || offline}
                onClick={async () => {
                  setSeeding(true);
                  try {
                    const res = await quantEdgeApi.seedDemoPaper();
                    toast.success(
                      res.already_seeded
                        ? "Sample NSE trades are already loaded."
                        : "Loaded 3 sample NSE paper trades on ₹10L account",
                    );
                    await loadOrders();
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : "Failed to load sample trades");
                  } finally {
                    setSeeding(false);
                  }
                }}
              >
                {seeding ? "Loading..." : "Load 3 Sample NSE Trades"}
              </Button>
              <Button variant="outline" size="sm" asChild>
                <Link href="/execution">Open Execution Center</Link>
              </Button>
            </div>
          }
        />
      ) : (
        <DataTable
          columns={columns}
          data={filtered}
          initialSorting={[{ id: "created_at", desc: true }]}
          emptyTitle="No matching orders"
          emptyDescription="Adjust your tab or search filter."
        />
      )}
    </div>
  );
}
