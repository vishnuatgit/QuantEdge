"use client";

import * as React from "react";
import { Download, Info } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/layout/page-header";
import { FilterBar } from "@/components/shared/filter-bar";
import { MetricCard } from "@/components/shared/metric-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { OrdersTable } from "@/components/tables/orders-table";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ORDERS } from "@/data/mock/orders";
import { downloadCsv } from "@/lib/csv";

type OrderTab = "all" | "open" | "completed" | "cancelled";

export default function OrdersPage() {
  const [tab, setTab] = React.useState<OrderTab>("all");
  const [search, setSearch] = React.useState("");

  const openOrders = React.useMemo(
    () => ORDERS.filter((o) => o.status === "open" || o.status === "partially_filled"),
    [],
  );
  const completedOrders = React.useMemo(
    () => ORDERS.filter((o) => o.status === "filled"),
    [],
  );
  const cancelledOrders = React.useMemo(
    () => ORDERS.filter((o) => o.status === "cancelled" || o.status === "rejected"),
    [],
  );

  const filtered = React.useMemo(() => {
    const base =
      tab === "open"
        ? openOrders
        : tab === "completed"
          ? completedOrders
          : tab === "cancelled"
            ? cancelledOrders
            : ORDERS;
    const q = search.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (o) =>
        o.id.toLowerCase().includes(q) ||
        o.symbol.toLowerCase().includes(q) ||
        o.type.toLowerCase().includes(q) ||
        o.side.toLowerCase().includes(q),
    );
  }, [tab, search, openOrders, completedOrders, cancelledOrders]);

  const handleExport = () => {
    downloadCsv(
      "quantedge-demo-orders.csv",
      filtered.map((o) => ({
        OrderID: o.id,
        Instrument: o.symbol,
        Side: o.side,
        OrderType: o.type,
        Quantity: o.quantity,
        Filled: o.filledQuantity,
        Price: o.avgFillPrice ?? o.price,
        Status: o.status,
        Timestamp: o.timestamp,
      })),
    );
    toast.info("Exported read-only demo orders CSV");
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Orders"
        description="Read-only simulated order blotter across open, completed and cancelled paper orders."
        badge={<StatusBadge label="Read-Only Demo Data" tone="warning" dot />}
        actions={
          <Button variant="outline" size="sm" onClick={handleExport}>
            <Download className="size-3.5" />
            Export CSV
          </Button>
        }
      />

      <div className="flex items-center gap-2 rounded-lg border border-border bg-surface/60 px-3 py-2 text-xs text-muted-foreground">
        <Info className="size-3.5 shrink-0 text-primary" />
        <span>
          Order placement and cancellation are intentionally disabled in Phase 1. All entries below
          are fictional demonstration records.
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricCard label="All Orders" value={String(ORDERS.length)} sublabel="Simulated blotter" />
        <MetricCard label="Open / Working" value={String(openOrders.length)} sublabel="Includes partial fills" />
        <MetricCard label="Completed" value={String(completedOrders.length)} deltaTone="positive" />
        <MetricCard label="Cancelled" value={String(cancelledOrders.length)} sublabel="Expired or paused" />
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs value={tab} onValueChange={(v) => setTab(v as OrderTab)}>
          <TabsList className="bg-surface-2">
            <TabsTrigger value="all" className="text-xs">
              All Orders ({ORDERS.length})
            </TabsTrigger>
            <TabsTrigger value="open" className="text-xs">
              Open ({openOrders.length})
            </TabsTrigger>
            <TabsTrigger value="completed" className="text-xs">
              Completed ({completedOrders.length})
            </TabsTrigger>
            <TabsTrigger value="cancelled" className="text-xs">
              Cancelled ({cancelledOrders.length})
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <FilterBar
          search={search}
          onSearchChange={setSearch}
          placeholder="Filter by order ID, symbol, side..."
        />
      </div>

      <OrdersTable orders={filtered} />
    </div>
  );
}
