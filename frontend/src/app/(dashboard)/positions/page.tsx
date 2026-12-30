"use client";

import * as React from "react";
import Link from "next/link";
import { Download, RefreshCw } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/layout/page-header";
import { useQuantEdge } from "@/components/providers/quantedge-store";
import { FilterBar } from "@/components/shared/filter-bar";
import { MetricCard } from "@/components/shared/metric-card";
import { EmptyState, LoadingState } from "@/components/shared/states";
import { StatusBadge } from "@/components/shared/status-badge";
import { PositionsTable } from "@/components/tables/positions-table";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { quantEdgeApi, type BackendPosition, type PaperAccountSnapshot } from "@/lib/api-client";
import { downloadCsv } from "@/lib/csv";
import { formatMoney, formatPercent } from "@/lib/format";
import type { Position } from "@/types";

export default function PositionsPage() {
  const { activeWorkspace, activeUserId } = useQuantEdge();
  const [account, setAccount] = React.useState<PaperAccountSnapshot | null>(null);
  const [rawPositions, setRawPositions] = React.useState<BackendPosition[]>([]);
  const [offline, setOffline] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const [strategyFilter, setStrategyFilter] = React.useState("all");
  const [seeding, setSeeding] = React.useState(false);
  const [loading, setLoading] = React.useState(true);

  const loadData = React.useCallback(async () => {
    try {
      const [acct, posRes] = await Promise.all([
        quantEdgeApi.getPaperAccount(),
        quantEdgeApi.getPaperPositions(),
      ]);
      setAccount(acct);
      setRawPositions(posRes.positions);
      setOffline(false);
    } catch {
      setOffline(true);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    Promise.all([quantEdgeApi.getPaperAccount(), quantEdgeApi.getPaperPositions()])
      .then(([acct, posRes]) => {
        if (!active) return;
        setAccount(acct);
        setRawPositions(posRes.positions);
        setOffline(false);
      })
      .catch(() => {
        if (active) setOffline(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeWorkspace.id, activeUserId]);

  const totalEquity = account?.total_equity ?? 1_000_000;
  const positions: Position[] = React.useMemo(
    () =>
      rawPositions.map((p) => ({
        id: String(p.id),
        symbol: p.instrument_id,
        displaySymbol: p.symbol,
        name: `${p.exchange} Cash Equity`,
        assetClass: "IN_EQUITY",
        sector: p.exchange,
        currency: "INR",
        quantity: p.quantity,
        avgEntry: p.avg_entry_price,
        currentPrice: p.last_price,
        marketValueLocal: p.market_value,
        marketValue: p.market_value,
        costBasis: p.cost_basis,
        unrealizedPnl: p.unrealized_pnl,
        unrealizedPnlPct: p.return_pct,
        dayPnl: 0,
        weight: totalEquity > 0 ? p.market_value / totalEquity : 0,
        strategyId: p.strategy_id ?? "manual",
        strategyName: p.strategy_id ?? "Manual Paper Order",
        openedAt: new Date().toISOString(),
      })),
    [rawPositions, totalEquity],
  );

  const strategyOptions = React.useMemo(
    () => [...new Set(positions.map((p) => p.strategyName))],
    [positions],
  );

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return positions.filter((p) => {
      if (strategyFilter !== "all" && p.strategyName !== strategyFilter) return false;
      if (
        q &&
        !p.displaySymbol.toLowerCase().includes(q) &&
        !p.symbol.toLowerCase().includes(q) &&
        !p.strategyName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [positions, search, strategyFilter]);

  const winners = filtered.filter((p) => p.unrealizedPnl >= 0).length;

  const handleExport = () => {
    downloadCsv(
      `quantedge-positions-${account?.account_id ?? "paper"}.csv`,
      filtered.map((p) => ({
        Symbol: p.displaySymbol,
        Instrument: p.symbol,
        Quantity: p.quantity,
        AvgEntry: p.avgEntry,
        LastPrice: p.currentPrice,
        MarketValueINR: p.marketValue.toFixed(2),
        UnrealizedPnLINR: p.unrealizedPnl.toFixed(2),
        ReturnPct: (p.unrealizedPnlPct * 100).toFixed(2),
        Strategy: p.strategyName,
      })),
    );
    toast.info("Exported workspace positions CSV");
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Positions"
        description={`Open simulated holdings for ${account?.account_id ?? activeWorkspace.name} with mark-to-market cost basis and unrealized P&L.`}
        badge={
          <StatusBadge
            label={offline ? "Backend Offline" : `${account?.account_id ?? "SIMULATED"} · Live Ledger`}
            tone={offline ? "warning" : "brand"}
            dot
          />
        }
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => void loadData()}>
              <RefreshCw className="size-3.5" />
              Refresh
            </Button>
            <Button variant="outline" size="sm" onClick={handleExport} disabled={filtered.length === 0}>
              <Download className="size-3.5" />
              Export CSV
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Open Positions"
          value={String(filtered.length)}
          sublabel={`${winners} profitable · ${filtered.length - winners} underwater`}
        />
        <MetricCard
          label="Market Value"
          value={formatMoney(account?.market_value ?? 0, { decimals: 2 })}
          sublabel="INR (mark-to-market)"
        />
        <MetricCard
          label="Unrealized P&L"
          value={formatMoney(account?.unrealized_pnl ?? 0, { decimals: 2, signed: true })}
          delta={
            (account?.invested_capital ?? 0) > 0
              ? formatPercent((account?.unrealized_pnl ?? 0) / (account?.invested_capital ?? 1))
              : "0.00%"
          }
          deltaTone={(account?.unrealized_pnl ?? 0) >= 0 ? "positive" : "negative"}
        />
        <MetricCard
          label="Realized P&L"
          value={formatMoney(account?.realized_pnl ?? 0, { decimals: 2, signed: true })}
          sublabel={`Trading costs: ${formatMoney(account?.total_trading_costs ?? 0)}`}
          deltaTone={(account?.realized_pnl ?? 0) >= 0 ? "positive" : "negative"}
        />
      </div>

      <FilterBar
        search={search}
        onSearchChange={setSearch}
        placeholder="Search symbol or strategy..."
      >
        <Select value={strategyFilter} onValueChange={setStrategyFilter}>
          <SelectTrigger aria-label="Filter positions by strategy" className="h-8 w-52 bg-surface-2 text-xs">
            <SelectValue placeholder="Strategy" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Strategies</SelectItem>
            {strategyOptions.map((s) => (
              <SelectItem key={s} value={s}>
                {s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FilterBar>

      {loading ? (
        <LoadingState rows={4} />
      ) : positions.length === 0 ? (
        <EmptyState
          title="No open positions in this workspace"
          description="Load 3 sample NSE paper trades right now or route custom orders in Execution Center."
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
                    await loadData();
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
        <PositionsTable positions={filtered} />
      )}
    </div>
  );
}
