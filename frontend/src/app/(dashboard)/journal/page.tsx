"use client";

import * as React from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { ArrowUpRight, BookOpen, Plus, RefreshCw, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/layout/page-header";
import { useQuantEdge } from "@/components/providers/quantedge-store";
import { FilterBar } from "@/components/shared/filter-bar";
import { EmptyState } from "@/components/shared/states";
import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { DEMO_AS_OF } from "@/constants/app";
import { INSTRUMENTS } from "@/data/market";
import { quantEdgeApi, type BackendJournalEntry } from "@/lib/api-client";
import { formatDate, formatMoney } from "@/lib/format";
import type { TradeOutcome } from "@/types";

const OUTCOME_TONE: Record<TradeOutcome, StatusTone> = {
  win: "positive",
  loss: "negative",
  breakeven: "neutral",
  open: "info",
};

const journalSchema = z.object({
  title: z.string().min(3, "Enter a brief title"),
  symbol: z.string().min(1),
  strategyId: z.string().min(1),
  side: z.enum(["BUY", "SELL"]),
  entryDate: z.string().min(8),
  exitDate: z.string().optional(),
  entryPrice: z.number().positive(),
  exitPrice: z.number().optional(),
  quantity: z.number().int().positive(),
  outcome: z.enum(["win", "loss", "breakeven", "open"]),
  pnl: z.number().optional(),
  tags: z.string(),
  notes: z.string().min(5, "Add trade context or execution notes"),
  lessons: z.string().min(5, "Capture a takeaway or lesson learned"),
  rating: z.number().min(1).max(5),
});

type JournalFormValues = z.infer<typeof journalSchema>;

export default function TradingJournalPage() {
  const { activeWorkspace, activeUserId, strategies } = useQuantEdge();
  const [entries, setEntries] = React.useState<BackendJournalEntry[]>([]);
  const [offline, setOffline] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const [outcomeFilter, setOutcomeFilter] = React.useState<string>("all");
  const [modalOpen, setModalOpen] = React.useState(false);

  const loadJournal = React.useCallback(async () => {
    try {
      const res = await quantEdgeApi.listJournal();
      setEntries(res.entries);
      setOffline(false);
    } catch {
      setOffline(true);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    quantEdgeApi
      .listJournal()
      .then((res) => {
        if (!active) return;
        setEntries(res.entries);
        setOffline(false);
      })
      .catch(() => {
        if (active) setOffline(true);
      });
    return () => {
      active = false;
    };
  }, [activeWorkspace.id, activeUserId]);

  const form = useForm<JournalFormValues>({
    resolver: zodResolver(journalSchema),
    defaultValues: {
      title: "",
      symbol: "RELIANCE",
      strategyId: strategies[0]?.id ?? "stg-ema-crossover",
      side: "BUY",
      entryDate: DEMO_AS_OF,
      exitDate: "",
      entryPrice: 2940,
      quantity: 25,
      outcome: "win",
      pnl: 4500,
      tags: "breakout, disciplined-exit",
      notes: "",
      lessons: "",
      rating: 4,
    },
  });

  const watchedSymbol = useWatch({ control: form.control, name: "symbol" });
  const watchedStrategyId = useWatch({ control: form.control, name: "strategyId" });
  const watchedOutcome = useWatch({ control: form.control, name: "outcome" });

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((e) => {
      if (outcomeFilter !== "all" && e.outcome !== outcomeFilter) return false;
      if (
        q &&
        !e.title.toLowerCase().includes(q) &&
        !e.symbol.toLowerCase().includes(q) &&
        !e.notes.toLowerCase().includes(q) &&
        !e.tags.some((t) => t.toLowerCase().includes(q))
      ) {
        return false;
      }
      return true;
    });
  }, [entries, search, outcomeFilter]);

  const onSubmit = async (values: JournalFormValues) => {
    try {
      await quantEdgeApi.createJournalEntry({
        title: values.title,
        symbol: values.symbol,
        strategy_id: values.strategyId,
        side: values.side,
        entry_date: values.entryDate,
        exit_date: values.exitDate || null,
        entry_price: values.entryPrice,
        exit_price: values.exitPrice || null,
        quantity: values.quantity,
        outcome: values.outcome,
        pnl: Number.isFinite(values.pnl) ? values.pnl : null,
        tags: values.tags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        notes: values.notes,
        lessons: values.lessons,
        rating: values.rating,
      });
      toast.success(`Saved journal entry in ${activeWorkspace.name}`);
      form.reset();
      setModalOpen(false);
      await loadJournal();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save journal entry");
    }
  };

  const handleDelete = async (entryId: string) => {
    try {
      await quantEdgeApi.deleteJournalEntry(entryId);
      toast.info("Deleted journal entry");
      await loadJournal();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete entry");
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Trading Journal"
        description={`Workspace-isolated trade post-mortems, execution notes and systematic lessons (${activeWorkspace.name}).`}
        badge={
          <StatusBadge
            label={offline ? "Backend Offline" : "Backend-Synced"}
            tone={offline ? "warning" : "brand"}
            dot
          />
        }
        actions={
          <>
            <Button variant="outline" size="sm" asChild>
              <Link href="/execution">
                Execution Center
                <ArrowUpRight className="size-3.5" />
              </Link>
            </Button>
            <Button variant="outline" size="sm" onClick={() => void loadJournal()}>
              <RefreshCw className="size-3.5" />
              Refresh
            </Button>
            <Button size="sm" onClick={() => setModalOpen(true)}>
              <Plus className="size-3.5" />
              New Journal Entry
            </Button>
          </>
        }
      />

      <FilterBar
        search={search}
        onSearchChange={setSearch}
        placeholder="Search title, symbol, notes or tags..."
      >
        <Select value={outcomeFilter} onValueChange={setOutcomeFilter}>
          <SelectTrigger aria-label="Filter journal entries by outcome" className="h-8 w-36 bg-surface-2 text-xs">
            <SelectValue placeholder="Outcome" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Outcomes</SelectItem>
            <SelectItem value="win">Win</SelectItem>
            <SelectItem value="loss">Loss</SelectItem>
            <SelectItem value="breakeven">Breakeven</SelectItem>
            <SelectItem value="open">Open</SelectItem>
          </SelectContent>
        </Select>
      </FilterBar>

      {filtered.length === 0 ? (
        <EmptyState
          title="No journal entries yet"
          description="Log a trade reflection to record it permanently in this workspace's journal."
          action={
            <Button size="sm" onClick={() => setModalOpen(true)}>
              <Plus className="size-3.5" />
              New Journal Entry
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {filtered.map((entry) => (
            <Card key={entry.id} className="border-border bg-card">
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <CardTitle className="flex items-center gap-1.5 text-sm font-semibold">
                        <BookOpen className="size-3.5 text-primary" />
                        {entry.title}
                      </CardTitle>
                      <StatusBadge
                        label={entry.outcome.toUpperCase()}
                        tone={OUTCOME_TONE[entry.outcome]}
                      />
                    </div>
                    <CardDescription className="mt-1 text-xs">
                      <Link
                        href={`/markets?symbol=${encodeURIComponent(entry.symbol)}`}
                        className="font-semibold text-foreground transition-colors hover:text-primary hover:underline"
                      >
                        {entry.symbol}
                      </Link>{" "}
                      ·{" "}
                      <Link
                        href={`/backtesting?strategy=${encodeURIComponent(entry.strategy_id)}&symbol=${encodeURIComponent(entry.symbol)}`}
                        className="transition-colors hover:text-primary hover:underline"
                      >
                        {entry.strategy_id}
                      </Link>{" "}
                      · Entry {formatDate(entry.entry_date)}
                      {entry.exit_date ? ` → Exit ${formatDate(entry.exit_date)}` : " (Open)"}
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-2">
                    {entry.pnl !== null && (
                      <span
                        className={`text-sm font-semibold num ${
                          entry.pnl >= 0 ? "text-positive" : "text-negative"
                        }`}
                      >
                        {formatMoney(entry.pnl, { decimals: 0, signed: true })}
                      </span>
                    )}
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      onClick={() => void handleDelete(entry.id)}
                      aria-label="Delete entry"
                    >
                      <Trash2 className="size-3.5 text-subtle hover:text-negative" />
                    </Button>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-3 text-xs">
                <p className="leading-relaxed text-muted-foreground">{entry.notes}</p>
                <div className="rounded-md border border-primary/25 bg-primary/8 px-3 py-2">
                  <div className="text-[10px] font-semibold tracking-wider text-primary uppercase">
                    Lesson Learned
                  </div>
                  <p className="mt-0.5 text-foreground/90">{entry.lessons}</p>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap gap-1.5">
                    {entry.tags.map((t) => (
                      <span
                        key={t}
                        className="rounded bg-surface-2 px-1.5 py-0.5 text-[10px] text-muted-foreground"
                      >
                        #{t}
                      </span>
                    ))}
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-2 text-[11px]">
                      <Link
                        href={`/markets?symbol=${encodeURIComponent(entry.symbol)}`}
                        className="font-medium text-muted-foreground hover:text-primary hover:underline"
                      >
                        Chart
                      </Link>
                      <Link
                        href={`/execution?symbol=${encodeURIComponent(entry.symbol)}`}
                        className="font-medium text-primary hover:underline"
                      >
                        Trade
                      </Link>
                    </div>
                    <div className="flex items-center gap-0.5">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star
                          key={i}
                          className={`size-3 ${
                            i < entry.rating ? "fill-warning text-warning" : "text-surface-3"
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="border-border bg-surface sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-base">New Journal Entry</DialogTitle>
            <DialogDescription className="text-xs">
              Persisted to <strong>{activeWorkspace.name}</strong> via the FastAPI backend.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-3 text-xs">
            <div className="space-y-1">
              <Label className="text-xs">Title</Label>
              <Input {...form.register("title")} placeholder="e.g. RELIANCE pullback entry" className="h-8 bg-surface-2 text-xs" />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label className="text-xs">Symbol</Label>
                <Select value={watchedSymbol} onValueChange={(v) => form.setValue("symbol", v)}>
                  <SelectTrigger className="h-8 bg-surface-2 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {INSTRUMENTS.map((i) => (
                      <SelectItem key={i.symbol} value={i.symbol}>
                        {i.displaySymbol}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Strategy</Label>
                <Select value={watchedStrategyId} onValueChange={(v) => form.setValue("strategyId", v)}>
                  <SelectTrigger className="h-8 bg-surface-2 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {strategies.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="space-y-1">
                <Label className="text-xs">Outcome</Label>
                <Select
                  value={watchedOutcome}
                  onValueChange={(v) => form.setValue("outcome", v as TradeOutcome)}
                >
                  <SelectTrigger className="h-8 bg-surface-2 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="win">Win</SelectItem>
                    <SelectItem value="loss">Loss</SelectItem>
                    <SelectItem value="breakeven">Breakeven</SelectItem>
                    <SelectItem value="open">Open</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Entry Date</Label>
                <Input type="date" {...form.register("entryDate")} className="h-8 bg-surface-2 text-xs num" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Exit Date</Label>
                <Input type="date" {...form.register("exitDate")} className="h-8 bg-surface-2 text-xs num" />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="space-y-1">
                <Label className="text-xs">Entry Price</Label>
                <Input
                  type="number"
                  step="0.01"
                  {...form.register("entryPrice", { valueAsNumber: true })}
                  className="h-8 bg-surface-2 text-xs num"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Quantity</Label>
                <Input
                  type="number"
                  {...form.register("quantity", { valueAsNumber: true })}
                  className="h-8 bg-surface-2 text-xs num"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Sim P&amp;L (INR)</Label>
                <Input
                  type="number"
                  {...form.register("pnl", { valueAsNumber: true })}
                  className="h-8 bg-surface-2 text-xs num"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Tags (comma separated)</Label>
              <Input {...form.register("tags")} className="h-8 bg-surface-2 text-xs" />
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Notes</Label>
              <Textarea
                rows={2}
                {...form.register("notes")}
                placeholder="Context, setup quality, execution observations..."
                className="bg-surface-2 text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Lessons Learned</Label>
              <Textarea
                rows={2}
                {...form.register("lessons")}
                placeholder="What to repeat or refine in the strategy rules..."
                className="bg-surface-2 text-xs"
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm">
                Save Entry
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
