"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, Plus, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/layout/page-header";
import { useQuantEdge } from "@/components/providers/quantedge-store";
import { FilterBar } from "@/components/shared/filter-bar";
import { EmptyState } from "@/components/shared/states";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { quantEdgeApi } from "@/lib/api-client";
import { formatCompact, formatPercent, formatPrice } from "@/lib/format";

interface BackendWatchlist {
  id: string;
  name: string;
  description: string;
  symbols: string[];
}

interface QuoteRow {
  instrument_id: string;
  symbol: string;
  exchange: string;
  last_price: number;
  change_pct: number;
  volume: number;
  source?: string;
}

const AVAILABLE_SYMBOLS = [
  "NSE:RELIANCE",
  "NSE:HDFCBANK",
  "NSE:ICICIBANK",
  "NSE:INFY",
  "NSE:TCS",
  "NSE:SBIN",
  "NSE:ITC",
  "NSE:LT",
  "NSE:AXISBANK",
  "NSE:BHARTIARTL",
  "NSE:TATAMOTORS",
  "NSE:MARUTI",
  "NSE:SUNPHARMA",
  "NSE:WIPRO",
  "NSE:BAJFINANCE",
  "BSE:500325",
  "NSE:NIFTY50",
  "NSE:NIFTYBANK",
  "BSE:SENSEX",
];

export default function WatchlistsPage() {
  const { activeWorkspace, activeUserId } = useQuantEdge();
  const [watchlists, setWatchlists] = React.useState<BackendWatchlist[]>([]);
  const [quotes, setQuotes] = React.useState<Record<string, QuoteRow>>({});
  const [activeId, setActiveId] = React.useState("");
  const [search, setSearch] = React.useState("");
  const [addInstOpen, setAddInstOpen] = React.useState(false);
  const [createOpen, setCreateOpen] = React.useState(false);
  const [newName, setNewName] = React.useState("");
  const [newDesc, setNewDesc] = React.useState("");

  const loadAll = React.useCallback(async () => {
    try {
      const res = await quantEdgeApi.listWatchlists();
      setWatchlists(res.watchlists);
      const allSyms = [...new Set(res.watchlists.flatMap((w) => w.symbols))];
      if (allSyms.length > 0) {
        const [qRes, pulseRes] = await Promise.all([
          quantEdgeApi.getQuotes(allSyms, "quantedge_sample").catch(() => ({ quotes: [] })),
          quantEdgeApi.getNseMarketPulse().catch(() => null),
        ]);
        const map: Record<string, QuoteRow> = {};
        for (const q of qRes.quotes as unknown as QuoteRow[]) {
          map[q.instrument_id] = q;
        }
        if (pulseRes) {
          for (const m of [...pulseRes.top_gainers, ...pulseRes.top_losers]) {
            const id = `NSE:${m.symbol}`;
            if (!map[id]) {
              map[id] = {
                instrument_id: id,
                symbol: m.symbol,
                exchange: "NSE",
                last_price: m.ltp,
                change_pct: m.change_pct / 100,
                volume: m.volume,
                source: "CSV",
              };
            }
          }
          for (const h of [...pulseRes.week52_highs, ...pulseRes.week52_lows]) {
            const id = `NSE:${h.symbol}`;
            if (!map[id]) {
              map[id] = {
                instrument_id: id,
                symbol: h.symbol,
                exchange: "NSE",
                last_price: h.ltp,
                change_pct: h.change_pct / 100,
                volume: 0,
                source: "CSV",
              };
            }
          }
        }
        setQuotes(map);
      }
      if (res.watchlists.length > 0 && !activeId) setActiveId(res.watchlists[0].id);
    } catch {
      // Keep UI responsive offline
    }
  }, [activeId]);

  React.useEffect(() => {
    let active = true;
    quantEdgeApi
      .listWatchlists()
      .then(async (res) => {
        if (!active) return;
        setWatchlists(res.watchlists);
        setActiveId((prev) =>
          res.watchlists.some((w) => w.id === prev) ? prev : res.watchlists[0]?.id ?? "",
        );
        const allSyms = [...new Set(res.watchlists.flatMap((w) => w.symbols))];
        if (allSyms.length > 0) {
          const [qRes, pulseRes] = await Promise.all([
            quantEdgeApi.getQuotes(allSyms, "quantedge_sample").catch(() => ({ quotes: [] })),
            quantEdgeApi.getNseMarketPulse().catch(() => null),
          ]);
          if (!active) return;
          const map: Record<string, QuoteRow> = {};
          for (const q of qRes.quotes as unknown as QuoteRow[]) {
            map[q.instrument_id] = q;
          }
          if (pulseRes) {
            for (const m of [...pulseRes.top_gainers, ...pulseRes.top_losers]) {
              const id = `NSE:${m.symbol}`;
              if (!map[id]) {
                map[id] = {
                  instrument_id: id,
                  symbol: m.symbol,
                  exchange: "NSE",
                  last_price: m.ltp,
                  change_pct: m.change_pct / 100,
                  volume: m.volume,
                  source: "CSV",
                };
              }
            }
            for (const h of [...pulseRes.week52_highs, ...pulseRes.week52_lows]) {
              const id = `NSE:${h.symbol}`;
              if (!map[id]) {
                map[id] = {
                  instrument_id: id,
                  symbol: h.symbol,
                  exchange: "NSE",
                  last_price: h.ltp,
                  change_pct: h.change_pct / 100,
                  volume: 0,
                  source: "CSV",
                };
              }
            }
          }
          setQuotes(map);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [activeWorkspace.id, activeUserId]);

  const activeList = watchlists.find((w) => w.id === activeId) ?? watchlists[0];
  const filteredSymbols = (activeList?.symbols ?? []).filter(
    (s) => !search.trim() || s.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const candidates = AVAILABLE_SYMBOLS.filter((s) => !(activeList?.symbols ?? []).includes(s));

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    try {
      const created = await quantEdgeApi.createWatchlist({ name: newName.trim(), description: newDesc.trim() });
      setNewName("");
      setNewDesc("");
      setCreateOpen(false);
      setActiveId(created.id);
      toast.success(`Created watchlist "${created.name}"`);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create watchlist");
    }
  };

  const handleDeleteList = async () => {
    if (!activeList || watchlists.length <= 1) return;
    const deletedId = activeList.id;
    const deletedName = activeList.name;
    try {
      await quantEdgeApi.deleteWatchlist(deletedId);
      setWatchlists((prev) => {
        const next = prev.filter((w) => w.id !== deletedId);
        setActiveId(next[0]?.id ?? "");
        return next;
      });
      toast.info(`Deleted "${deletedName}"`);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete watchlist");
    }
  };

  const handleAddSym = async (sym: string) => {
    if (!activeList) return;
    try {
      await quantEdgeApi.addWatchlistSymbol(activeList.id, sym);
      toast.success(`Added ${sym}`);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add symbol");
    }
  };

  const handleRemoveSym = async (sym: string) => {
    if (!activeList) return;
    try {
      await quantEdgeApi.removeWatchlistSymbol(activeList.id, sym);
      toast.info(`Removed ${sym}`);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to remove symbol");
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Watchlists"
        description={`Workspace-persisted NSE & BSE watchlists backed by live FastAPI quotes (${activeWorkspace.name}).`}
        badge={<StatusBadge label="Backend-Persisted" tone="brand" dot />}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => void loadAll()}>
              <RefreshCw className="size-3.5" />
              Refresh
            </Button>
            <Button variant="outline" size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="size-3.5" />
              New Watchlist
            </Button>
            <Button size="sm" onClick={() => setAddInstOpen(true)} disabled={!activeList}>
              <Plus className="size-3.5" />
              Add Instrument
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Select watchlist"
          className="inline-flex min-h-9 flex-wrap items-center gap-1 rounded-lg bg-surface-2 p-1"
        >
          {watchlists.map((wl) => {
            const active = wl.id === activeList?.id;
            return (
              <button
                key={wl.id}
                type="button"
                aria-pressed={active}
                onClick={() => setActiveId(wl.id)}
                className={`inline-flex h-7 items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  active
                    ? "bg-surface text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <span>{wl.name}</span>
                <span className="rounded bg-surface-2 px-1.5 py-0.5 text-[10px] text-subtle num">
                  {wl.symbols.length}
                </span>
              </button>
            );
          })}
        </div>

        {watchlists.length > 1 && activeList && (
          <Button variant="ghost" size="xs" className="text-negative" onClick={() => void handleDeleteList()}>
            <Trash2 className="size-3.5" />
            Delete List
          </Button>
        )}
      </div>

      <FilterBar search={search} onSearchChange={setSearch} placeholder="Filter symbols in this watchlist..." />

      {filteredSymbols.length === 0 ? (
        <EmptyState
          title="No instruments in this watchlist"
          description="Add NSE/BSE equities or indices to monitor live quotes."
          action={
            <Button size="sm" onClick={() => setAddInstOpen(true)}>
              <Plus className="size-3.5" />
              Add Instrument
            </Button>
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-surface-2/60 text-[11px] font-semibold text-subtle uppercase">
                <th className="px-3 py-2.5">Instrument</th>
                <th className="px-3 py-2.5 text-right">Last Price (₹)</th>
                <th className="px-3 py-2.5 text-right">Change %</th>
                <th className="hidden px-3 py-2.5 text-right sm:table-cell">Volume</th>
                <th className="px-3 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {filteredSymbols.map((sym) => {
                const q = quotes[sym];
                return (
                  <tr key={sym} className="transition-colors duration-150 hover:bg-surface-2/70">
                    <td className="px-3 py-2.5 font-semibold text-foreground">
                      <span className="inline-flex items-center gap-1.5">
                        <Link
                          href={`/markets?symbol=${encodeURIComponent(sym)}`}
                          className="transition-colors hover:text-primary hover:underline"
                        >
                          {sym}
                        </Link>
                        {q?.source === "CSV" && (
                          <span className="rounded bg-info/15 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-info">
                            CSV
                          </span>
                        )}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right num">
                      {q ? formatPrice(q.last_price, "INR") : "—"}
                    </td>
                    <td className={`px-3 py-2.5 text-right font-medium num ${(q?.change_pct ?? 0) >= 0 ? "text-positive" : "text-negative"}`}>
                      {q ? formatPercent(q.change_pct) : "—"}
                    </td>
                    <td className="hidden px-3 py-2.5 text-right text-muted-foreground num sm:table-cell">
                      {q?.volume ? formatCompact(q.volume) : "—"}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Button variant="outline" size="xs" asChild>
                          <Link href={`/execution?symbol=${encodeURIComponent(sym)}`}>
                            Trade
                          </Link>
                        </Button>
                        <Button variant="ghost" size="xs" asChild>
                          <Link href={`/backtesting?symbol=${encodeURIComponent(sym)}`}>
                            <ArrowUpRight className="size-3.5" />
                            Backtest
                          </Link>
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          aria-label={`Remove ${sym} from watchlist`}
                          onClick={() => void handleRemoveSym(sym)}
                        >
                          <Trash2 className="size-3.5 text-subtle hover:text-negative" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="border-border bg-surface sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">New Watchlist</DialogTitle>
            <DialogDescription className="text-xs">
              Persisted inside workspace <strong>{activeWorkspace.name}</strong>.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="wl-new-name" className="text-xs">Name</Label>
              <Input id="wl-new-name" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="e.g. Banking Alpha" className="h-8 bg-surface-2 text-xs" required />
            </div>
            <div className="space-y-1">
              <Label htmlFor="wl-new-desc" className="text-xs">Description</Label>
              <Input id="wl-new-desc" value={newDesc} onChange={(e) => setNewDesc(e.target.value)} placeholder="Optional notes" className="h-8 bg-surface-2 text-xs" />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button type="submit" size="sm">Create Watchlist</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={addInstOpen} onOpenChange={setAddInstOpen}>
        <DialogContent className="border-border bg-surface sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">Add Instrument</DialogTitle>
            <DialogDescription className="text-xs">Select an NSE/BSE instrument to add to {activeList?.name}.</DialogDescription>
          </DialogHeader>
          <div className="grid max-h-64 grid-cols-2 gap-2 overflow-y-auto py-1">
            {candidates.map((sym) => (
              <Button key={sym} variant="outline" size="sm" className="justify-start text-xs" onClick={() => void handleAddSym(sym)}>
                <Plus className="size-3" />
                {sym}
              </Button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
