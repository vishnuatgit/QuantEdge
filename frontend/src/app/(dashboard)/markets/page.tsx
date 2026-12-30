"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, RefreshCw, Star } from "lucide-react";
import { toast } from "sonner";

import { CandlestickChart, type OhlcvBarPoint } from "@/components/charts/candlestick-chart";
import { NseMarketPulsePanel } from "@/components/dashboard/nse-market-pulse";
import { PageHeader } from "@/components/layout/page-header";
import { OrderbookImpactCard } from "@/components/markets/orderbook-impact-card";
import { useQuantEdge } from "@/components/providers/quantedge-store";
import { FilterBar } from "@/components/shared/filter-bar";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { quantEdgeApi } from "@/lib/api-client";
import { formatCompact, formatPercent, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";

interface InstRow {
  id: string;
  exchange: string;
  symbol: string;
  name: string;
  instrument_type: string;
  sector: string;
  last_price?: number;
  change_pct?: number;
  volume?: number;
  quote_source?: "CSV_IMPORTED" | "SIMULATED";
}

export default function MarketsPage() {
  const { activeWorkspace, activeUserId } = useQuantEdge();
  const [typeFilter, setTypeFilter] = React.useState<"ALL" | "EQUITY" | "INDEX" | "DERIV">("EQUITY");
  const [providerId, setProviderId] = React.useState("quantedge_sample");
  const [search, setSearch] = React.useState("");
  const [instruments, setInstruments] = React.useState<InstRow[]>([]);
  const [selectedId, setSelectedId] = React.useState("NSE:RELIANCE");
  const [chartBars, setChartBars] = React.useState<OhlcvBarPoint[]>([]);
  const [chartSource, setChartSource] = React.useState("SIMULATED");
  const [offline, setOffline] = React.useState(false);
  const appliedQuerySymbolRef = React.useRef<string | null>(null);

  const matchInstrument = React.useCallback((rawSymbol: string, list: InstRow[]): InstRow | undefined => {
    const clean = decodeURIComponent(rawSymbol).trim().toUpperCase();
    if (!clean) return undefined;
    const bare = clean.includes(":") ? clean.split(":").slice(1).join(":") : clean;
    const alias =
      bare === "NIFTY" || bare === "NIFTY 50" || bare === "NIFTY50"
        ? "NIFTY50"
        : bare === "BANKNIFTY" || bare === "NIFTYBANK"
          ? "BANKNIFTY"
          : bare;
    return (
      list.find((i) => i.id.toUpperCase() === clean) ??
      list.find((i) => i.id.toUpperCase() === `NSE:${bare}`) ??
      list.find((i) => i.id.toUpperCase() === `NSE:${alias}`) ??
      list.find((i) => i.symbol.toUpperCase() === bare) ??
      list.find((i) => i.id.toUpperCase() === `BSE:${bare}`) ??
      list.find((i) => i.symbol.toUpperCase() === alias)
    );
  }, []);

  const applyTypeFilterFor = React.useCallback((inst: InstRow) => {
    if (inst.instrument_type === "INDEX") {
      setTypeFilter("INDEX");
    } else if (inst.instrument_type.includes("FUTURE") || inst.instrument_type.includes("OPTION")) {
      setTypeFilter("DERIV");
    } else if (inst.instrument_type === "EQUITY") {
      setTypeFilter("EQUITY");
    } else {
      setTypeFilter("ALL");
    }
  }, []);

  React.useEffect(() => {
    if (typeof window === "undefined" || instruments.length === 0) return;
    const raw = new URLSearchParams(window.location.search).get("symbol");
    if (!raw || appliedQuerySymbolRef.current === raw) return;
    appliedQuerySymbolRef.current = raw;
    const timer = window.setTimeout(() => {
      const matched = matchInstrument(raw, instruments);
      if (matched) {
        setSelectedId(matched.id);
        applyTypeFilterFor(matched);
      } else {
        const normalized = raw.includes(":") ? raw.toUpperCase() : `NSE:${raw.toUpperCase()}`;
        setSelectedId(normalized);
        setTypeFilter("ALL");
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [instruments, matchInstrument, applyTypeFilterFor]);

  const handleSelectFromPulse = React.useCallback(
    (instId: string) => {
      const matched = matchInstrument(instId, instruments);
      const nextId = matched?.id ?? instId.toUpperCase();
      setSelectedId(nextId);
      if (matched) {
        applyTypeFilterFor(matched);
      } else {
        setTypeFilter("ALL");
      }
      if (typeof window !== "undefined") {
        window.history.replaceState(null, "", `/markets?symbol=${encodeURIComponent(nextId)}`);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    },
    [instruments, matchInstrument, applyTypeFilterFor],
  );

  const loadMarkets = React.useCallback(async () => {
    try {
      const instRes = await quantEdgeApi.listInstruments();
      const raw = instRes.instruments as unknown as InstRow[];
      const ids = raw.map((r) => r.id);
      const nseIds = ids.filter((id) => id.startsWith("NSE:"));
      const [qRes, nseRes] = await Promise.all([
        quantEdgeApi.getQuotes(ids, "quantedge_sample").catch(() => ({ quotes: [] })),
        nseIds.length > 0
          ? quantEdgeApi.getQuotes(nseIds, "nse_market_watch").catch(() => ({ quotes: [] }))
          : Promise.resolve({ quotes: [] }),
      ]);
      const qMap = new Map<
        string,
        { last_price: number; change_pct: number; volume: number; quote_source: "CSV_IMPORTED" | "SIMULATED" }
      >();
      for (const q of qRes.quotes as { instrument_id: string; last_price: number; change_pct: number; volume: number }[]) {
        qMap.set(q.instrument_id, { ...q, quote_source: "SIMULATED" });
      }
      for (const q of nseRes.quotes as { instrument_id: string; last_price: number; change_pct: number; volume: number }[]) {
        qMap.set(q.instrument_id, { ...q, quote_source: "CSV_IMPORTED" });
      }
      setInstruments(
        raw.map((r) => {
          const q = qMap.get(r.id);
          return {
            ...r,
            last_price: q?.last_price,
            change_pct: q?.change_pct,
            volume: q?.volume,
            quote_source: q?.quote_source,
          };
        }),
      );
      setOffline(false);
    } catch {
      setOffline(true);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    quantEdgeApi
      .listInstruments()
      .then(async (instRes) => {
        if (!active) return;
        const raw = instRes.instruments as unknown as InstRow[];
        const ids = raw.map((r) => r.id);
        const nseIds = ids.filter((id) => id.startsWith("NSE:"));
        const [qRes, nseRes] = await Promise.all([
          quantEdgeApi.getQuotes(ids, "quantedge_sample").catch(() => ({ quotes: [] })),
          nseIds.length > 0
            ? quantEdgeApi.getQuotes(nseIds, "nse_market_watch").catch(() => ({ quotes: [] }))
            : Promise.resolve({ quotes: [] }),
        ]);
        if (!active) return;
        const qMap = new Map<
          string,
          { last_price: number; change_pct: number; volume: number; quote_source: "CSV_IMPORTED" | "SIMULATED" }
        >();
        for (const q of qRes.quotes as { instrument_id: string; last_price: number; change_pct: number; volume: number }[]) {
          qMap.set(q.instrument_id, { ...q, quote_source: "SIMULATED" });
        }
        for (const q of nseRes.quotes as { instrument_id: string; last_price: number; change_pct: number; volume: number }[]) {
          qMap.set(q.instrument_id, { ...q, quote_source: "CSV_IMPORTED" });
        }
        setInstruments(
          raw.map((r) => {
            const q = qMap.get(r.id);
            return {
              ...r,
              last_price: q?.last_price,
              change_pct: q?.change_pct,
              volume: q?.volume,
              quote_source: q?.quote_source,
            };
          }),
        );
        setOffline(false);
      })
      .catch(() => {
        if (active) setOffline(true);
      });
    return () => {
      active = false;
    };
  }, [activeWorkspace.id, activeUserId]);

  React.useEffect(() => {
    let active = true;
    quantEdgeApi
      .getHistoricalBars(selectedId, providerId, "1d")
      .then((res) => {
        if (!active) return;
        const tail = res.bars.slice(-365);
        setChartBars(
          tail.map((b) => ({
            date: b.timestamp.slice(0, 10),
            open: Number(b.open),
            high: Number(b.high),
            low: Number(b.low),
            close: Number(b.close),
            volume: Number(b.volume),
          })),
        );
        setChartSource(res.data_source_type);
      })
      .catch(() => {
        if (!active) return;
        setChartBars([]);
        setChartSource("UNAVAILABLE");
      });
    return () => {
      active = false;
    };
  }, [selectedId, providerId]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return instruments.filter((i) => {
      if (typeFilter === "EQUITY" && i.instrument_type !== "EQUITY") return false;
      if (typeFilter === "INDEX" && i.instrument_type !== "INDEX") return false;
      if (typeFilter === "DERIV" && !i.instrument_type.includes("FUTURE") && !i.instrument_type.includes("OPTION"))
        return false;
      if (q && !i.id.toLowerCase().includes(q) && !i.name.toLowerCase().includes(q) && !i.symbol.toLowerCase().includes(q))
        return false;
      return true;
    });
  }, [instruments, typeFilter, search]);

  const selected = instruments.find((i) => i.id === selectedId) ?? filtered[0];

  const handleAddToWatchlist = async (symbolId: string) => {
    try {
      const wls = await quantEdgeApi.listWatchlists();
      const target = wls.watchlists[0];
      if (!target) return toast.error("Create a watchlist first.");
      await quantEdgeApi.addWatchlistSymbol(target.id, symbolId);
      toast.success(`Added ${symbolId} to "${target.name}"`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update watchlist");
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Markets"
        description="Live backend NSE & BSE instrument master with distinct exchange tokens, historical OHLCV charting and Kaggle/Sample provenance switching."
        badge={
          <StatusBadge
            label={offline ? "Backend Offline" : `Chart Source: ${chartSource}`}
            tone={offline ? "warning" : chartSource === "IMPORTED" ? "positive" : "brand"}
            dot
          />
        }
        actions={
          <div className="flex items-center gap-2">
            <Select value={providerId} onValueChange={setProviderId}>
              <SelectTrigger aria-label="Market data provider" className="h-8 w-52 bg-surface-2 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="quantedge_sample">Sample Dataset (SIMULATED)</SelectItem>
                <SelectItem value="yahoo_finance">Yahoo Finance Live-Delayed (NSE/BSE)</SelectItem>
                <SelectItem value="csv_imported">Kaggle NSE Split-Adj (IMPORTED)</SelectItem>
                <SelectItem value="eod_bhavcopy">Official EOD Bhavcopy (END_OF_DAY)</SelectItem>
              </SelectContent>
            </Select>
            <Button variant="outline" size="sm" onClick={() => void loadMarkets()}>
              <RefreshCw className="size-3.5" />
              Refresh
            </Button>
          </div>
        }
      />

      <div
        role="group"
        aria-label="Instrument type filter"
        className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-border bg-surface-2 p-1"
      >
        {(
          [
            { id: "EQUITY", label: "NSE / BSE Equities" },
            { id: "INDEX", label: "Indian Indices" },
            { id: "DERIV", label: "F&O Contracts" },
            { id: "ALL", label: `All (${instruments.length})` },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={typeFilter === item.id}
            onClick={() => setTypeFilter(item.id)}
            className={cn(
              "rounded-md px-3 py-1 text-xs font-medium transition-colors",
              typeFilter === item.id
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      <FilterBar search={search} onSearchChange={setSearch} placeholder="Search symbol, name or exchange token..." />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="overflow-x-auto rounded-lg border border-border bg-card xl:col-span-7">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-surface-2/60 text-[11px] font-semibold text-subtle uppercase">
                <th className="px-3 py-2.5">Instrument</th>
                <th className="px-3 py-2.5 text-right">Last (₹)</th>
                <th className="px-3 py-2.5 text-right">Change %</th>
                <th className="hidden px-3 py-2.5 text-right sm:table-cell">Volume</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {filtered.map((inst) => (
                <tr
                  key={inst.id}
                  onClick={() => setSelectedId(inst.id)}
                  className={cn(
                    "cursor-pointer transition-colors duration-150 hover:bg-surface-2/70",
                    selected?.id === inst.id && "bg-surface-2 shadow-[inset_2px_0_0_0_var(--primary)]",
                  )}
                >
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold text-foreground">{inst.symbol}</span>
                      <span className="rounded bg-surface px-1.5 py-0.5 text-[10px] text-subtle">{inst.exchange}</span>
                      {inst.quote_source === "CSV_IMPORTED" ? (
                        <span className="rounded border border-primary/30 bg-primary/10 px-1.5 py-0.5 text-[9px] font-semibold text-primary">
                          NSE CSV
                        </span>
                      ) : inst.quote_source === "SIMULATED" ? (
                        <span className="rounded bg-surface-2 px-1.5 py-0.5 text-[9px] font-medium text-subtle">
                          SIM
                        </span>
                      ) : null}
                    </div>
                    <div className="max-w-[200px] truncate text-[11px] text-subtle">{inst.name}</div>
                  </td>
                  <td className="px-3 py-2.5 text-right font-medium text-foreground num">
                    {inst.last_price !== undefined ? formatPrice(inst.last_price, "INR") : "—"}
                  </td>
                  <td
                    className={cn(
                      "px-3 py-2.5 text-right font-medium num",
                      (inst.change_pct ?? 0) >= 0 ? "text-positive" : "text-negative",
                    )}
                  >
                    {inst.change_pct !== undefined ? formatPercent(inst.change_pct) : "—"}
                  </td>
                  <td className="hidden px-3 py-2.5 text-right text-muted-foreground num sm:table-cell">
                    {inst.volume ? formatCompact(inst.volume) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <Card className="border-border bg-card xl:col-span-5">
          <CardHeader className="pb-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <CardTitle className="text-base font-semibold">{selected?.symbol ?? selectedId}</CardTitle>
                <CardDescription className="text-xs">
                  {selected?.id} · {selected?.sector} · {selected?.name}
                </CardDescription>
              </div>
              <Button
                variant="outline"
                size="xs"
                onClick={() => selected && void handleAddToWatchlist(selected.id)}
              >
                <Star className="size-3.5" />
                Watch
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {chartBars.length > 0 ? (
              <CandlestickChart bars={chartBars} symbol={selected?.symbol ?? selectedId} height={310} />
            ) : (
              <div className="flex h-72 items-center justify-center rounded border border-border/60 bg-surface-2/40 px-4 text-center text-xs text-muted-foreground">
                No{" "}
                {providerId === "csv_imported"
                  ? "imported Kaggle NSE"
                  : providerId === "eod_bhavcopy"
                    ? "EOD Bhavcopy"
                    : providerId === "yahoo_finance"
                      ? "Yahoo Finance delayed"
                      : "sample"}{" "}
                bars available for{" "}
                {selectedId}. Switch provider or upload CSV in Data Sources.
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              <Button size="sm" asChild>
                <Link href={`/backtesting?symbol=${encodeURIComponent(selected?.id ?? selectedId)}`}>
                  Backtest Instrument
                  <ArrowUpRight className="size-3.5" />
                </Link>
              </Button>
              <Button size="sm" variant="outline" asChild>
                <Link href={`/execution?symbol=${encodeURIComponent(selected?.id ?? selectedId)}`}>
                  Paper Trade
                  <ArrowUpRight className="size-3.5" />
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      <OrderbookImpactCard
        instrumentId={selected?.id ?? selectedId}
        symbol={selected?.symbol ?? selectedId}
        providerId={
          providerId === "yahoo_finance" ||
          providerId === "csv_imported" ||
          providerId === "eod_bhavcopy"
            ? "quantedge_sample"
            : providerId
        }
      />

      <NseMarketPulsePanel onSelectSymbol={handleSelectFromPulse} />
    </div>
  );
}
