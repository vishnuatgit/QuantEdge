"use client";

import * as React from "react";
import { Download } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/layout/page-header";
import { FilterBar } from "@/components/shared/filter-bar";
import { MetricCard } from "@/components/shared/metric-card";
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
import { PORTFOLIO_SUMMARY, POSITIONS } from "@/data/portfolio";
import { downloadCsv } from "@/lib/csv";
import { formatMoney, formatPercent } from "@/lib/format";

export default function PositionsPage() {
  const [search, setSearch] = React.useState("");
  const [strategyFilter, setStrategyFilter] = React.useState("all");
  const [assetFilter, setAssetFilter] = React.useState("all");

  const strategyOptions = React.useMemo(
    () => [...new Set(POSITIONS.map((p) => p.strategyName))],
    [],
  );

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return POSITIONS.filter((p) => {
      if (strategyFilter !== "all" && p.strategyName !== strategyFilter) return false;
      if (assetFilter !== "all" && p.assetClass !== assetFilter) return false;
      if (
        q &&
        !p.displaySymbol.toLowerCase().includes(q) &&
        !p.name.toLowerCase().includes(q) &&
        !p.sector.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [search, strategyFilter, assetFilter]);

  const winners = filtered.filter((p) => p.unrealizedPnl >= 0).length;

  const handleExport = () => {
    downloadCsv(
      "quantedge-demo-positions.csv",
      filtered.map((p) => ({
        Symbol: p.displaySymbol,
        Instrument: p.name,
        Quantity: p.quantity,
        AvgEntry: p.avgEntry,
        CurrentPrice: p.currentPrice,
        MarketValueINR: Math.round(p.marketValue),
        UnrealizedPnLINR: Math.round(p.unrealizedPnl),
        ReturnPct: (p.unrealizedPnlPct * 100).toFixed(2),
        Strategy: p.strategyName,
      })),
    );
    toast.info("Exported simulated positions CSV");
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Positions"
        description="Open simulated portfolio holdings with cost basis, market value, unrealized P&L and strategy attribution."
        badge={<StatusBadge label="Simulated Holdings" tone="brand" dot />}
        actions={
          <Button variant="outline" size="sm" onClick={handleExport}>
            <Download className="size-3.5" />
            Export CSV
          </Button>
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
          value={formatMoney(PORTFOLIO_SUMMARY.marketValue, { decimals: 0 })}
          sublabel="INR equivalent"
        />
        <MetricCard
          label="Unrealized P&L"
          value={formatMoney(PORTFOLIO_SUMMARY.unrealizedPnl, { decimals: 0, signed: true })}
          delta={formatPercent(
            PORTFOLIO_SUMMARY.unrealizedPnl / PORTFOLIO_SUMMARY.investedCapital,
          )}
          deltaTone={PORTFOLIO_SUMMARY.unrealizedPnl >= 0 ? "positive" : "negative"}
        />
        <MetricCard
          label="Day's P&L"
          value={formatMoney(PORTFOLIO_SUMMARY.dayPnl, { decimals: 0, signed: true })}
          delta={formatPercent(PORTFOLIO_SUMMARY.dayPnlPct)}
          deltaTone={PORTFOLIO_SUMMARY.dayPnl >= 0 ? "positive" : "negative"}
        />
      </div>

      <FilterBar
        search={search}
        onSearchChange={setSearch}
        placeholder="Search symbol, instrument or sector..."
      >
        <Select value={assetFilter} onValueChange={setAssetFilter}>
          <SelectTrigger className="h-8 w-40 bg-surface-2 text-xs">
            <SelectValue placeholder="Asset Class" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Asset Classes</SelectItem>
            <SelectItem value="IN_EQUITY">Indian Equities</SelectItem>
            <SelectItem value="US_EQUITY">US Equities</SelectItem>
            <SelectItem value="ETF">ETFs</SelectItem>
            <SelectItem value="CRYPTO">Cryptocurrency</SelectItem>
          </SelectContent>
        </Select>

        <Select value={strategyFilter} onValueChange={setStrategyFilter}>
          <SelectTrigger className="h-8 w-48 bg-surface-2 text-xs">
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

      <PositionsTable positions={filtered} />
    </div>
  );
}
