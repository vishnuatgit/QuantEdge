"use client";

import * as React from "react";
import Link from "next/link";
import { FlaskConical, Plus } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/layout/page-header";
import { useQuantEdge } from "@/components/providers/quantedge-store";
import { FilterBar } from "@/components/shared/filter-bar";
import { MetricCard } from "@/components/shared/metric-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { StrategyTable } from "@/components/tables/strategy-table";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatPercent, formatRatio } from "@/lib/format";
import type { Strategy, StrategyCategory, StrategyStatus, Timeframe } from "@/types";

export default function StrategyLibraryPage() {
  const { strategies, addStrategy, updateStrategyStatus, settings } = useQuantEdge();
  const [search, setSearch] = React.useState("");
  const [category, setCategory] = React.useState<string>("all");
  const [status, setStatus] = React.useState<string>("all");
  const [modalOpen, setModalOpen] = React.useState(false);

  // Quick-create modal fields
  const [name, setName] = React.useState("");
  const [cat, setCat] = React.useState<StrategyCategory>("Momentum");
  const [universe, setUniverse] = React.useState("NIFTY 50 equities");
  const [timeframe, setTimeframe] = React.useState<Timeframe>("1D");

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return strategies.filter((s) => {
      if (category !== "all" && s.category !== category) return false;
      if (status !== "all" && s.status !== status) return false;
      if (
        q &&
        !s.name.toLowerCase().includes(q) &&
        !s.universe.toLowerCase().includes(q) &&
        !s.category.toLowerCase().includes(q) &&
        !s.tags.some((t) => t.toLowerCase().includes(q))
      ) {
        return false;
      }
      return true;
    });
  }, [strategies, search, category, status]);

  const activeCount = strategies.filter((s) => s.status === "active").length;
  const avgReturn =
    strategies.reduce((a, s) => a + s.simulatedReturn, 0) / Math.max(strategies.length, 1);
  const avgSharpe = strategies.reduce((a, s) => a + s.sharpe, 0) / Math.max(strategies.length, 1);

  const handleToggleStatus = (stg: Strategy) => {
    const next: StrategyStatus = stg.status === "active" ? "paused" : "active";
    updateStrategyStatus(stg.id, next);
    toast.success(`${stg.name} marked as ${next} (demo state)`);
  };

  const handleQuickCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    addStrategy({
      name: name.trim(),
      category: cat,
      description: `Prototype systematic ${cat.toLowerCase()} strategy on ${universe}.`,
      universe,
      symbols: ["RELIANCE", "INFY"],
      timeframe,
      status: "draft",
      health: "idle",
      simulatedReturn: 0.142,
      sharpe: 1.15,
      maxDrawdown: -0.095,
      winRate: 0.52,
      totalTrades: 64,
      signalsToday: 0,
      author: settings.displayName,
      tags: [cat.toLowerCase(), timeframe],
    });
    toast.success(`Added "${name.trim()}" to Strategy Library`);
    setName("");
    setModalOpen(false);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Strategy Library"
        description="Catalogue of systematic trading strategies with simulated historical metrics and status controls."
        badge={<StatusBadge label="Simulated Performance" tone="warning" dot />}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => setModalOpen(true)}>
              <Plus className="size-3.5" />
              Quick Add
            </Button>
            <Button size="sm" asChild>
              <Link href="/strategy-lab">
                <FlaskConical className="size-3.5" />
                Open Strategy Lab
              </Link>
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard label="Total Strategies" value={String(strategies.length)} sublabel="In workspace" />
        <MetricCard
          label="Active (Paper)"
          value={String(activeCount)}
          delta={`${strategies.length - activeCount} paused / draft`}
          deltaTone="positive"
        />
        <MetricCard
          label="Avg. Simulated Return"
          value={formatPercent(avgReturn)}
          delta="Historical demo"
          deltaTone={avgReturn >= 0 ? "positive" : "negative"}
        />
        <MetricCard label="Avg. Sharpe Ratio" value={formatRatio(avgSharpe)} sublabel="Simulated" />
      </div>

      <FilterBar
        search={search}
        onSearchChange={setSearch}
        placeholder="Search strategies, universes, tags..."
      >
        <Select value={category} onValueChange={setCategory}>
          <SelectTrigger className="h-8 w-44 bg-surface-2 text-xs">
            <SelectValue placeholder="Category" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Categories</SelectItem>
            <SelectItem value="Momentum">Momentum</SelectItem>
            <SelectItem value="Mean Reversion">Mean Reversion</SelectItem>
            <SelectItem value="Trend Following">Trend Following</SelectItem>
            <SelectItem value="Volatility">Volatility</SelectItem>
            <SelectItem value="Statistical Arbitrage">Statistical Arbitrage</SelectItem>
            <SelectItem value="Rotation">Rotation</SelectItem>
          </SelectContent>
        </Select>

        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="h-8 w-36 bg-surface-2 text-xs">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Statuses</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="paused">Paused</SelectItem>
            <SelectItem value="backtesting">Backtesting</SelectItem>
            <SelectItem value="draft">Draft</SelectItem>
          </SelectContent>
        </Select>
      </FilterBar>

      <StrategyTable strategies={filtered} onToggleStatus={handleToggleStatus} />

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="border-border bg-surface sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">Quick Add Strategy</DialogTitle>
            <DialogDescription className="text-xs">
              Create a draft strategy stub in local state. Use Strategy Lab for full rule building.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleQuickCreate} className="space-y-3">
            <div className="space-y-1.5">
              <Label className="text-xs">Strategy Name</Label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Dual Momentum ETF"
                className="h-8 bg-surface-2 text-xs"
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1.5">
                <Label className="text-xs">Category</Label>
                <Select value={cat} onValueChange={(v) => setCat(v as StrategyCategory)}>
                  <SelectTrigger className="h-8 bg-surface-2 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Momentum">Momentum</SelectItem>
                    <SelectItem value="Mean Reversion">Mean Reversion</SelectItem>
                    <SelectItem value="Trend Following">Trend Following</SelectItem>
                    <SelectItem value="Volatility">Volatility</SelectItem>
                    <SelectItem value="Statistical Arbitrage">Statistical Arbitrage</SelectItem>
                    <SelectItem value="Rotation">Rotation</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Timeframe</Label>
                <Select value={timeframe} onValueChange={(v) => setTimeframe(v as Timeframe)}>
                  <SelectTrigger className="h-8 bg-surface-2 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(["15m", "1H", "4H", "1D", "1W"] as Timeframe[]).map((tf) => (
                      <SelectItem key={tf} value={tf}>
                        {tf}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Instrument Universe</Label>
              <Input
                value={universe}
                onChange={(e) => setUniverse(e.target.value)}
                className="h-8 bg-surface-2 text-xs"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm">
                Create Draft
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
