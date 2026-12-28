"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { BookOpen, Plus, Star, Trash2 } from "lucide-react";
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
import { formatDate, formatMoney } from "@/lib/format";
import type { OrderSide, TradeOutcome } from "@/types";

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
  quantity: z.number().positive(),
  outcome: z.enum(["win", "loss", "breakeven", "open"]),
  pnl: z.number().optional(),
  tags: z.string(),
  notes: z.string().min(5, "Add trade context or execution notes"),
  lessons: z.string().min(5, "Capture a takeaway or lesson learned"),
  rating: z.number().min(1).max(5),
});

type JournalFormValues = z.infer<typeof journalSchema>;

export default function TradingJournalPage() {
  const { journalEntries, addJournalEntry, deleteJournalEntry, strategies } = useQuantEdge();
  const [search, setSearch] = React.useState("");
  const [outcomeFilter, setOutcomeFilter] = React.useState<string>("all");
  const [modalOpen, setModalOpen] = React.useState(false);

  const strategyMap = React.useMemo(
    () => new Map(strategies.map((s) => [s.id, s.name])),
    [strategies],
  );

  const form = useForm<JournalFormValues>({
    resolver: zodResolver(journalSchema),
    defaultValues: {
      title: "",
      symbol: "RELIANCE",
      strategyId: strategies[0]?.id ?? "stg-momentum-breakout",
      side: "BUY",
      entryDate: DEMO_AS_OF,
      exitDate: "",
      entryPrice: 2940,
      quantity: 50,
      outcome: "win",
      pnl: 8500,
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
    return journalEntries.filter((e) => {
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
  }, [journalEntries, search, outcomeFilter]);

  const onSubmit = (values: JournalFormValues) => {
    addJournalEntry({
      title: values.title,
      symbol: values.symbol,
      strategyId: values.strategyId,
      side: values.side as OrderSide,
      entryDate: values.entryDate,
      exitDate: values.exitDate || undefined,
      entryPrice: values.entryPrice,
      exitPrice: values.exitPrice || undefined,
      quantity: values.quantity,
      outcome: values.outcome as TradeOutcome,
      pnl: values.pnl,
      tags: values.tags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
      notes: values.notes,
      lessons: values.lessons,
      rating: values.rating as 1 | 2 | 3 | 4 | 5,
    });
    toast.success("Journal entry saved to local state");
    form.reset();
    setModalOpen(false);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Trading Journal"
        description="Structured trade post-mortems, execution notes, tags and systematic lessons learned."
        badge={<StatusBadge label="Local State · Demo" tone="brand" />}
        actions={
          <Button size="sm" onClick={() => setModalOpen(true)}>
            <Plus className="size-3.5" />
            New Journal Entry
          </Button>
        }
      />

      <FilterBar
        search={search}
        onSearchChange={setSearch}
        placeholder="Search title, symbol, notes or tags..."
      >
        <Select value={outcomeFilter} onValueChange={setOutcomeFilter}>
          <SelectTrigger className="h-8 w-36 bg-surface-2 text-xs">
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
          title="No journal entries match"
          description="Clear filters or log a new trade reflection."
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
                      <span className="font-semibold text-foreground">{entry.symbol}</span> ·{" "}
                      {strategyMap.get(entry.strategyId) ?? entry.strategyId} · Entry{" "}
                      {formatDate(entry.entryDate)}
                      {entry.exitDate ? ` → Exit ${formatDate(entry.exitDate)}` : " (Open)"}
                    </CardDescription>
                  </div>
                  <div className="flex items-center gap-2">
                    {entry.pnl !== undefined && (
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
                      onClick={() => {
                        deleteJournalEntry(entry.id);
                        toast.info("Deleted journal entry");
                      }}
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
                        className="rounded bg-surface-2 px-2 py-0.5 font-mono text-[10px] text-muted-foreground"
                      >
                        #{t}
                      </span>
                    ))}
                  </div>
                  <div className="flex items-center gap-0.5" title={`Execution rating: ${entry.rating}/5`}>
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star
                        key={i}
                        className={
                          i < entry.rating
                            ? "size-3 fill-warning text-warning"
                            : "size-3 text-border"
                        }
                      />
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Creation modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto border-border bg-surface sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-base">Log Trading Journal Entry</DialogTitle>
            <DialogDescription className="text-xs">
              Frontend-only journal record stored in local session state.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-3 text-xs">
            <div className="space-y-1">
              <Label className="text-xs">Entry Title</Label>
              <Input
                {...form.register("title")}
                placeholder="e.g. RELIANCE breakout continuation"
                className="h-8 bg-surface-2 text-xs"
              />
              {form.formState.errors.title && (
                <p className="text-[11px] text-negative">{form.formState.errors.title.message}</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <Label className="text-xs">Instrument</Label>
                <Select
                  value={watchedSymbol}
                  onValueChange={(v) => form.setValue("symbol", v)}
                >
                  <SelectTrigger className="h-8 bg-surface-2 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {INSTRUMENTS.slice(0, 18).map((i) => (
                      <SelectItem key={i.symbol} value={i.symbol}>
                        {i.displaySymbol}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <Label className="text-xs">Strategy</Label>
                <Select
                  value={watchedStrategyId}
                  onValueChange={(v) => form.setValue("strategyId", v)}
                >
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
                  step="0.01"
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
