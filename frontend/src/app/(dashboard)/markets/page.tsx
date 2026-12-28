"use client";

import * as React from "react";
import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowUpRight, Plus, Star } from "lucide-react";
import { toast } from "sonner";

import { PerformanceChart } from "@/components/charts/performance-chart";
import { PageHeader } from "@/components/layout/page-header";
import { useQuantEdge } from "@/components/providers/quantedge-store";
import { FilterBar } from "@/components/shared/filter-bar";
import { StatusBadge } from "@/components/shared/status-badge";
import { LoadingState } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getInstrument, getIntradaySeries, getPriceHistory, INSTRUMENTS, slicePeriod } from "@/data/market";
import { ASSET_CLASS_LABELS, ASSET_CLASS_ORDER } from "@/data/mock/instruments";
import { formatCompact, formatPercent, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AssetClass, ChartPeriod, Instrument } from "@/types";

const MARKET_PERIODS: ChartPeriod[] = ["1D", "1W", "1M", "3M", "6M", "1Y"];

function MarketsContent() {
  const searchParams = useSearchParams();
  const initialSym = searchParams.get("symbol");
  const initialInst = initialSym ? getInstrument(initialSym) : undefined;

  const [assetClass, setAssetClass] = React.useState<AssetClass>(
    initialInst?.assetClass ?? "IN_EQUITY",
  );
  const [search, setSearch] = React.useState("");
  const [selectedSymbol, setSelectedSymbol] = React.useState<string>(
    initialInst?.symbol ?? "RELIANCE",
  );
  const [period, setPeriod] = React.useState<ChartPeriod>("3M");

  const { watchlists, addSymbolToWatchlist } = useQuantEdge();

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return INSTRUMENTS.filter((i) => {
      if (!q && i.assetClass !== assetClass) return false;
      if (
        q &&
        !i.symbol.toLowerCase().includes(q) &&
        !i.displaySymbol.toLowerCase().includes(q) &&
        !i.name.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [assetClass, search]);

  const selected: Instrument =
    getInstrument(selectedSymbol) ?? filtered[0] ?? INSTRUMENTS[0];

  const chartData = React.useMemo(() => {
    if (period === "1D") {
      return getIntradaySeries(selected.symbol).map((p) => ({ label: p.date, value: p.value }));
    }
    return slicePeriod(getPriceHistory(selected.symbol), period).map((p) => ({
      label: p.date,
      value: p.value,
    }));
  }, [selected.symbol, period]);

  const handleAddWatchlist = (sym: string) => {
    const target = watchlists[0];
    if (!target) return;
    if (target.symbols.includes(sym)) {
      toast.info(`${sym} is already in ${target.name}`);
      return;
    }
    addSymbolToWatchlist(target.id, sym);
    toast.success(`Added ${sym} to ${target.name}`);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Markets"
        description="Multi-asset market intelligence across equities, ETFs, indices, futures, FX, commodities and crypto."
        badge={<StatusBadge label="Simulated Snapshot" tone="warning" dot />}
      />

      <Tabs
        value={assetClass}
        onValueChange={(v) => {
          const next = v as AssetClass;
          setAssetClass(next);
          const first = INSTRUMENTS.find((i) => i.assetClass === next);
          if (first) setSelectedSymbol(first.symbol);
        }}
      >
        <div className="overflow-x-auto pb-1">
          <TabsList className="h-9 bg-surface-2">
            {ASSET_CLASS_ORDER.map((cls) => (
              <TabsTrigger key={cls} value={cls} className="px-3 text-xs">
                {ASSET_CLASS_LABELS[cls]}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
      </Tabs>

      <FilterBar
        search={search}
        onSearchChange={setSearch}
        placeholder="Search any symbol across all asset classes..."
      >
        <span className="text-xs text-subtle">
          Showing <strong className="text-foreground num">{filtered.length}</strong> instruments
        </span>
      </FilterBar>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Instruments table */}
        <div className="overflow-x-auto rounded-lg border border-border bg-card xl:col-span-7">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-surface-2/60 text-[11px] font-semibold tracking-wider text-subtle uppercase">
                <th className="px-3 py-2.5">Instrument</th>
                <th className="px-3 py-2.5 text-right">Price</th>
                <th className="px-3 py-2.5 text-right">Change %</th>
                <th className="hidden px-3 py-2.5 text-right sm:table-cell">Volume</th>
                <th className="hidden px-3 py-2.5 text-right md:table-cell">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {filtered.map((inst) => {
                const isSelected = inst.symbol === selected.symbol;
                const isOpen = inst.venue === "US" || inst.venue === "CRYPTO" || inst.venue === "FX";
                return (
                  <tr
                    key={inst.symbol}
                    onClick={() => setSelectedSymbol(inst.symbol)}
                    className={cn(
                      "cursor-pointer transition-colors hover:bg-surface-2/60",
                      isSelected && "bg-surface-2",
                    )}
                  >
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-foreground">{inst.displaySymbol}</span>
                        <span className="rounded bg-surface px-1.5 py-0.5 text-[10px] text-subtle">
                          {inst.exchange}
                        </span>
                      </div>
                      <div className="max-w-[200px] truncate text-[11px] text-subtle">
                        {inst.name}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right font-medium text-foreground num">
                      {formatPrice(inst.price, inst.currency, inst.decimals)}
                    </td>
                    <td className="px-3 py-2.5 text-right num">
                      <span
                        className={
                          inst.changePct >= 0
                            ? "font-medium text-positive"
                            : "font-medium text-negative"
                        }
                      >
                        {formatPercent(inst.changePct)}
                      </span>
                    </td>
                    <td className="hidden px-3 py-2.5 text-right text-muted-foreground num sm:table-cell">
                      {inst.volume > 0 ? formatCompact(inst.volume) : "—"}
                    </td>
                    <td className="hidden px-3 py-2.5 text-right md:table-cell">
                      <StatusBadge
                        label={isOpen ? "Open (Sim)" : "Closed (Sim)"}
                        tone={isOpen ? "positive" : "neutral"}
                        dot
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Instrument detail preview */}
        <Card className="border-border bg-card xl:col-span-5">
          <CardHeader className="pb-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <CardTitle className="text-base font-semibold">
                    {selected.displaySymbol}
                  </CardTitle>
                  <StatusBadge label={selected.exchange} tone="neutral" />
                </div>
                <CardDescription className="text-xs">{selected.name}</CardDescription>
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="outline"
                  size="xs"
                  onClick={() => handleAddWatchlist(selected.symbol)}
                >
                  <Star className="size-3" />
                  Watch
                </Button>
                <Button variant="outline" size="xs" asChild>
                  <Link href={`/backtesting?symbol=${encodeURIComponent(selected.symbol)}`}>
                    <Plus className="size-3" />
                    Backtest
                  </Link>
                </Button>
              </div>
            </div>

            <div className="mt-3 flex items-baseline justify-between gap-3">
              <div className="flex items-baseline gap-2.5 num">
                <span className="text-2xl font-semibold text-foreground">
                  {formatPrice(selected.price, selected.currency, selected.decimals)}
                </span>
                <span
                  className={
                    selected.changePct >= 0
                      ? "text-xs font-semibold text-positive"
                      : "text-xs font-semibold text-negative"
                  }
                >
                  {formatPercent(selected.changePct)}
                </span>
              </div>
              <div className="inline-flex rounded-md border border-border bg-surface-2 p-0.5">
                {MARKET_PERIODS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPeriod(p)}
                    className={cn(
                      "rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors",
                      period === p
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            <PerformanceChart
              data={chartData}
              variant="area"
              valueFormat="price"
              currency={selected.currency}
              decimals={selected.decimals}
              isDateLabel
              height={220}
              color={selected.changePct >= 0 ? "#54d6c4" : "#f16c75"}
            />

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              {[
                { label: "Open", val: formatPrice(selected.open, selected.currency, selected.decimals) },
                { label: "Prev Close", val: formatPrice(selected.prevClose, selected.currency, selected.decimals) },
                { label: "Session High", val: formatPrice(selected.high, selected.currency, selected.decimals) },
                { label: "Session Low", val: formatPrice(selected.low, selected.currency, selected.decimals) },
                { label: "52W High", val: formatPrice(selected.high52w, selected.currency, selected.decimals) },
                { label: "52W Low", val: formatPrice(selected.low52w, selected.currency, selected.decimals) },
                { label: "Sector", val: selected.sector },
                { label: "Volume", val: selected.volume > 0 ? formatCompact(selected.volume) : "Index / OTC" },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="flex items-center justify-between rounded-md border border-border/60 bg-surface-2/40 px-2.5 py-1.5"
                >
                  <span className="text-subtle">{stat.label}</span>
                  <span className="font-medium text-foreground num">{stat.val}</span>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between rounded-md border border-border/60 bg-surface-2/30 px-3 py-2 text-[11px] text-subtle">
              <span>Demo price series · synthetic historical curve</span>
              <Link
                href="/strategy-lab"
                className="inline-flex items-center gap-0.5 font-medium text-primary hover:underline"
              >
                Build rule
                <ArrowUpRight className="size-3" />
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function MarketsPage() {
  return (
    <Suspense fallback={<LoadingState rows={8} />}>
      <MarketsContent />
    </Suspense>
  );
}
