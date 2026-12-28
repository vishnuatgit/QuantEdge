"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, Plus, Trash2 } from "lucide-react";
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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getInstrument, getPeriodChange, INSTRUMENTS } from "@/data/market";
import { formatCompact, formatPercent, formatPrice } from "@/lib/format";

export default function WatchlistsPage() {
  const {
    watchlists,
    createWatchlist,
    deleteWatchlist,
    addSymbolToWatchlist,
    removeSymbolFromWatchlist,
  } = useQuantEdge();

  const [activeId, setActiveId] = React.useState(watchlists[0]?.id ?? "");
  const [search, setSearch] = React.useState("");
  const [addInstOpen, setAddInstOpen] = React.useState(false);
  const [addSearch, setAddSearch] = React.useState("");
  const [createOpen, setCreateOpen] = React.useState(false);
  const [newName, setNewName] = React.useState("");
  const [newDesc, setNewDesc] = React.useState("");

  const activeList = watchlists.find((w) => w.id === activeId) ?? watchlists[0];

  const rows = React.useMemo(() => {
    if (!activeList) return [];
    const q = search.trim().toLowerCase();
    return activeList.symbols
      .map((s) => getInstrument(s))
      .filter((i): i is NonNullable<typeof i> => Boolean(i))
      .filter(
        (i) =>
          !q ||
          i.displaySymbol.toLowerCase().includes(q) ||
          i.name.toLowerCase().includes(q),
      );
  }, [activeList, search]);

  const candidates = React.useMemo(() => {
    const q = addSearch.trim().toLowerCase();
    return INSTRUMENTS.filter(
      (i) =>
        !activeList?.symbols.includes(i.symbol) &&
        (!q ||
          i.displaySymbol.toLowerCase().includes(q) ||
          i.name.toLowerCase().includes(q)),
    ).slice(0, 12);
  }, [addSearch, activeList]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const id = createWatchlist(newName, newDesc);
    setActiveId(id);
    setNewName("");
    setNewDesc("");
    setCreateOpen(false);
    toast.success(`Created watchlist "${newName.trim()}"`);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Watchlists"
        description="Track custom instrument universes with local frontend state."
        badge={<StatusBadge label="Local State · Demo" tone="brand" />}
        actions={
          <>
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
        <Tabs value={activeList?.id} onValueChange={setActiveId}>
          <TabsList className="h-9 bg-surface-2">
            {watchlists.map((wl) => (
              <TabsTrigger key={wl.id} value={wl.id} className="gap-1.5 px-3 text-xs">
                <span>{wl.name}</span>
                <span className="rounded bg-surface px-1.5 py-0.5 text-[10px] text-subtle num">
                  {wl.symbols.length}
                </span>
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        {watchlists.length > 1 && activeList && (
          <Button
            variant="ghost"
            size="xs"
            className="text-negative hover:text-negative"
            onClick={() => {
              const next = watchlists.find((w) => w.id !== activeList.id);
              deleteWatchlist(activeList.id);
              if (next) setActiveId(next.id);
              toast.info(`Deleted watchlist "${activeList.name}"`);
            }}
          >
            <Trash2 className="size-3.5" />
            Delete List
          </Button>
        )}
      </div>

      <FilterBar
        search={search}
        onSearchChange={setSearch}
        placeholder="Filter symbols in this watchlist..."
      >
        {activeList?.description && (
          <span className="text-xs text-subtle">{activeList.description}</span>
        )}
      </FilterBar>

      {rows.length === 0 ? (
        <EmptyState
          title="No instruments in this watchlist"
          description="Add Indian equities, US equities, ETFs, indices or crypto to monitor."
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
              <tr className="border-b border-border bg-surface-2/60 text-[11px] font-semibold tracking-wider text-subtle uppercase">
                <th className="px-3 py-2.5">Instrument</th>
                <th className="px-3 py-2.5 text-right">Price</th>
                <th className="px-3 py-2.5 text-right">1D Change</th>
                <th className="px-3 py-2.5 text-right">1W Perf</th>
                <th className="px-3 py-2.5 text-right">1M Perf</th>
                <th className="hidden px-3 py-2.5 text-right sm:table-cell">Volume</th>
                <th className="px-3 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {rows.map((inst) => {
                const perf1W = getPeriodChange(inst.symbol, 5);
                const perf1M = getPeriodChange(inst.symbol, 21);
                return (
                  <tr key={inst.symbol} className="transition-colors hover:bg-surface-2/40">
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-foreground">{inst.displaySymbol}</span>
                        <span className="rounded bg-surface-2 px-1.5 py-0.5 text-[10px] text-subtle">
                          {inst.exchange}
                        </span>
                      </div>
                      <div className="text-[11px] text-subtle">{inst.name}</div>
                    </td>
                    <td className="px-3 py-2.5 text-right font-medium text-foreground num">
                      {formatPrice(inst.price, inst.currency, inst.decimals)}
                    </td>
                    <td className="px-3 py-2.5 text-right num">
                      <StatusBadge
                        label={formatPercent(inst.changePct)}
                        tone={inst.changePct >= 0 ? "positive" : "negative"}
                      />
                    </td>
                    <td
                      className={`px-3 py-2.5 text-right font-medium num ${
                        perf1W >= 0 ? "text-positive" : "text-negative"
                      }`}
                    >
                      {formatPercent(perf1W)}
                    </td>
                    <td
                      className={`px-3 py-2.5 text-right font-medium num ${
                        perf1M >= 0 ? "text-positive" : "text-negative"
                      }`}
                    >
                      {formatPercent(perf1M)}
                    </td>
                    <td className="hidden px-3 py-2.5 text-right text-muted-foreground num sm:table-cell">
                      {inst.volume > 0 ? formatCompact(inst.volume) : "—"}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button variant="ghost" size="xs" asChild>
                          <Link href={`/markets?symbol=${encodeURIComponent(inst.symbol)}`}>
                            Chart
                            <ArrowUpRight className="size-3" />
                          </Link>
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => {
                            removeSymbolFromWatchlist(activeList.id, inst.symbol);
                            toast.info(`Removed ${inst.displaySymbol} from ${activeList.name}`);
                          }}
                          aria-label={`Remove ${inst.displaySymbol}`}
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

      {/* Add instrument modal */}
      <Dialog open={addInstOpen} onOpenChange={setAddInstOpen}>
        <DialogContent className="border-border bg-surface sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">Add Instrument to {activeList?.name}</DialogTitle>
            <DialogDescription className="text-xs">
              Select from the demo instrument catalogue.
            </DialogDescription>
          </DialogHeader>
          <Input
            value={addSearch}
            onChange={(e) => setAddSearch(e.target.value)}
            placeholder="Search symbol or name (e.g. NVDA, TCS, GOLD)..."
            className="h-8 bg-surface-2 text-xs"
          />
          <div className="max-h-72 divide-y divide-border/60 overflow-y-auto rounded-md border border-border">
            {candidates.map((inst) => (
              <div
                key={inst.symbol}
                className="flex items-center justify-between px-3 py-2 text-xs hover:bg-surface-2/60"
              >
                <div>
                  <div className="font-semibold text-foreground">{inst.displaySymbol}</div>
                  <div className="text-[11px] text-subtle">{inst.name}</div>
                </div>
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => {
                    addSymbolToWatchlist(activeList.id, inst.symbol);
                    toast.success(`Added ${inst.displaySymbol}`);
                  }}
                >
                  <Plus className="size-3" />
                  Add
                </Button>
              </div>
            ))}
            {candidates.length === 0 && (
              <div className="p-4 text-center text-xs text-subtle">No matching instruments available.</div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Create watchlist modal */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="border-border bg-surface sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">Create Watchlist</DialogTitle>
            <DialogDescription className="text-xs">
              Group instruments into a custom local watchlist.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="wl-name" className="text-xs">
                Watchlist Name
              </Label>
              <Input
                id="wl-name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. High-Beta Momentum"
                className="h-8 bg-surface-2 text-xs"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="wl-desc" className="text-xs">
                Description (optional)
              </Label>
              <Input
                id="wl-desc"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Focus area or screening criteria"
                className="h-8 bg-surface-2 text-xs"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm">
                Create Watchlist
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
