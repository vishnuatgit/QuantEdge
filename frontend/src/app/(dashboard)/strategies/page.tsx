"use client";

import * as React from "react";
import Link from "next/link";
import type { ColumnDef } from "@tanstack/react-table";
import { FlaskConical, Play, Plus, RefreshCw, ShieldCheck, Pause, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/layout/page-header";
import { StrategyAdvisorCard } from "@/components/intelligence/strategy-advisor-card";
import { useQuantEdge } from "@/components/providers/quantedge-store";
import { FilterBar } from "@/components/shared/filter-bar";
import { MetricCard } from "@/components/shared/metric-card";
import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { DataTable } from "@/components/tables/data-table";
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
import { quantEdgeApi, type BackendStrategy } from "@/lib/api-client";
import { formatPercent, formatRatio } from "@/lib/format";

const STATUS_TONE: Record<string, StatusTone> = {
  draft: "neutral",
  validated: "info",
  backtested: "info",
  approved: "brand",
  paper_trading: "positive",
  paused: "warning",
  archived: "neutral",
};

export default function StrategyLibraryPage() {
  const { activeWorkspace, activeUserId, hasPermission } = useQuantEdge();
  const [strategies, setStrategies] = React.useState<BackendStrategy[]>([]);
  const [offline, setOffline] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const [category, setCategory] = React.useState<string>("all");
  const [status, setStatus] = React.useState<string>("all");
  const [modalOpen, setModalOpen] = React.useState(false);

  const [name, setName] = React.useState("");
  const [cat, setCat] = React.useState("Momentum");
  const [strategyKey, setStrategyKey] = React.useState("ema_crossover");
  const [universe, setUniverse] = React.useState("NSE:RELIANCE, NSE:INFY");
  const [timeframe, setTimeframe] = React.useState("1d");

  const canCreate = hasPermission("strategy:create");

  const loadStrategies = React.useCallback(async () => {
    try {
      const res = await quantEdgeApi.listStrategies();
      setStrategies(res.strategies);
      setOffline(false);
    } catch {
      setOffline(true);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    quantEdgeApi
      .listStrategies()
      .then((res) => {
        if (!active) return;
        setStrategies(res.strategies);
        setOffline(false);
      })
      .catch(() => {
        if (active) setOffline(true);
      });
    return () => {
      active = false;
    };
  }, [activeWorkspace.id, activeUserId]);

  const handleTransition = React.useCallback(
    async (stg: BackendStrategy, target: string) => {
      try {
        await quantEdgeApi.updateStrategyLifecycle(stg.id, target);
        toast.success(`${stg.name} → ${target.replace("_", " ")}`);
        await loadStrategies();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Lifecycle transition failed");
      }
    },
    [loadStrategies],
  );

  const handleDelete = React.useCallback(
    async (stg: BackendStrategy) => {
      try {
        await quantEdgeApi.deleteStrategy(stg.id);
        setStrategies((prev) => prev.filter((item) => item.id !== stg.id));
        toast.info(`Deleted "${stg.name}"`);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Failed to delete strategy");
      }
    },
    [],
  );

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return strategies.filter((s) => {
      if (category !== "all" && s.category !== category) return false;
      if (status !== "all" && s.lifecycle_status !== status) return false;
      if (
        q &&
        !s.name.toLowerCase().includes(q) &&
        !s.strategy_key.toLowerCase().includes(q) &&
        !s.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [strategies, search, category, status]);

  const columns = React.useMemo<ColumnDef<BackendStrategy>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Strategy",
        cell: ({ row }) => (
          <div>
            <div className="font-semibold text-foreground">{row.original.name}</div>
            <div className="text-[11px] text-subtle">
              {row.original.category} · {row.original.strategy_key} ·{" "}
              {row.original.workspace_id === "global" ? "Shared" : row.original.workspace_id}
            </div>
          </div>
        ),
      },
      {
        accessorKey: "universe",
        header: "Universe",
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground">
            {row.original.universe.slice(0, 3).join(", ")}
            {row.original.universe.length > 3 ? ` +${row.original.universe.length - 3}` : ""}
          </span>
        ),
      },
      {
        accessorKey: "timeframe",
        header: "TF",
        cell: ({ row }) => <span className="font-mono text-xs">{row.original.timeframe}</span>,
      },
      {
        accessorKey: "lifecycle_status",
        header: "Lifecycle",
        cell: ({ row }) => (
          <StatusBadge
            label={row.original.lifecycle_status.replace("_", " ").toUpperCase()}
            tone={STATUS_TONE[row.original.lifecycle_status] ?? "neutral"}
            dot
          />
        ),
      },
      {
        id: "return",
        header: "Last BT Return",
        cell: ({ row }) => {
          const ret = row.original.last_backtest_metrics?.total_return;
          return ret !== undefined ? (
            <span className={`num font-medium ${ret >= 0 ? "text-positive" : "text-negative"}`}>
              {formatPercent(ret)}
            </span>
          ) : (
            <span className="text-xs text-subtle">—</span>
          );
        },
      },
      {
        id: "sharpe",
        header: "Sharpe",
        cell: ({ row }) => {
          const sh = row.original.last_backtest_metrics?.sharpe_ratio;
          return sh !== undefined ? (
            <span className="num text-foreground">{formatRatio(sh)}</span>
          ) : (
            <span className="text-xs text-subtle">—</span>
          );
        },
      },
      {
        id: "actions",
        header: "Actions",
        cell: ({ row }) => {
          const s = row.original;
          return (
            <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
              {s.lifecycle_status === "draft" && (
                <Button variant="outline" size="xs" onClick={() => void handleTransition(s, "validated")}>
                  Validate
                </Button>
              )}
              {s.lifecycle_status === "backtested" && (
                <Button variant="outline" size="xs" onClick={() => void handleTransition(s, "approved")}>
                  <ShieldCheck className="size-3" />
                  Approve
                </Button>
              )}
              {(s.lifecycle_status === "approved" || s.lifecycle_status === "paused") && (
                <Button variant="outline" size="xs" onClick={() => void handleTransition(s, "paper_trading")}>
                  <Play className="size-3" />
                  Deploy
                </Button>
              )}
              {s.lifecycle_status === "paper_trading" && (
                <Button variant="outline" size="xs" onClick={() => void handleTransition(s, "paused")}>
                  <Pause className="size-3" />
                  Pause
                </Button>
              )}
              <Button variant="ghost" size="xs" asChild>
                <Link
                  href={`/backtesting?strategy=${encodeURIComponent(
                    s.strategy_key === "visual_custom" ? s.id : s.strategy_key || s.id,
                  )}`}
                >
                  Backtest
                </Link>
              </Button>
              {s.workspace_id !== "global" && (
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label={`Delete strategy ${s.name}`}
                  title={`Delete "${s.name}"`}
                  onClick={() => void handleDelete(s)}
                >
                  <Trash2 className="size-3.5 text-subtle transition-colors hover:text-negative" />
                </Button>
              )}
            </div>
          );
        },
      },
    ],
    [handleTransition, handleDelete],
  );

  const activeCount = strategies.filter((s) => s.lifecycle_status === "paper_trading").length;
  const approvedCount = strategies.filter((s) => s.lifecycle_status === "approved").length;
  const backtested = strategies.filter((s) => s.last_backtest_metrics?.sharpe_ratio !== undefined);
  const avgSharpe =
    backtested.length > 0
      ? backtested.reduce((a, s) => a + (s.last_backtest_metrics?.sharpe_ratio ?? 0), 0) / backtested.length
      : 0;

  const handleQuickCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      await quantEdgeApi.createStrategy({
        name: name.trim(),
        strategy_key: strategyKey,
        category: cat,
        description: `Systematic ${cat.toLowerCase()} strategy created in ${activeWorkspace.name}.`,
        exchange: "NSE",
        universe: universe
          .split(",")
          .map((u) => u.trim())
          .filter(Boolean),
        timeframe,
      });
      toast.success(`Created "${name.trim()}" in workspace ${activeWorkspace.name}`);
      setName("");
      setModalOpen(false);
      await loadStrategies();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create strategy");
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Strategy Library"
        description={`Workspace-isolated strategies plus shared built-in templates with server-enforced lifecycle governance (${activeWorkspace.name}).`}
        badge={
          <StatusBadge
            label={offline ? "Backend Offline" : "Backend-Synced · RBAC Guarded"}
            tone={offline ? "warning" : "brand"}
            dot
          />
        }
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => void loadStrategies()}>
              <RefreshCw className="size-3.5" />
              Refresh
            </Button>
            <Button variant="outline" size="sm" onClick={() => setModalOpen(true)} disabled={!canCreate}>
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
        <MetricCard label="Total Strategies" value={String(strategies.length)} sublabel={activeWorkspace.name} />
        <MetricCard label="Paper Trading" value={String(activeCount)} deltaTone="positive" sublabel="Deployed live-paper" />
        <MetricCard label="Approved Ready" value={String(approvedCount)} sublabel="Ready for deployment" />
        <MetricCard label="Avg Backtested Sharpe" value={backtested.length ? formatRatio(avgSharpe) : "—"} sublabel={`${backtested.length} backtested`} />
      </div>

      <StrategyAdvisorCard instrumentId="NSE:RELIANCE" compact />

      <FilterBar
        search={search}
        onSearchChange={setSearch}
        placeholder="Search strategies, keys or categories..."
      >
        <Select value={category} onValueChange={setCategory}>
          <SelectTrigger aria-label="Filter strategies by category" className="h-8 w-44 bg-surface-2 text-xs">
            <SelectValue placeholder="Category" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Categories</SelectItem>
            <SelectItem value="Trend Following">Trend Following</SelectItem>
            <SelectItem value="Mean Reversion">Mean Reversion</SelectItem>
            <SelectItem value="Momentum">Momentum</SelectItem>
            <SelectItem value="Breakout">Breakout</SelectItem>
          </SelectContent>
        </Select>

        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger aria-label="Filter strategies by lifecycle status" className="h-8 w-40 bg-surface-2 text-xs">
            <SelectValue placeholder="Lifecycle" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Lifecycle</SelectItem>
            <SelectItem value="draft">Draft</SelectItem>
            <SelectItem value="validated">Validated</SelectItem>
            <SelectItem value="backtested">Backtested</SelectItem>
            <SelectItem value="approved">Approved</SelectItem>
            <SelectItem value="paper_trading">Paper Trading</SelectItem>
            <SelectItem value="paused">Paused</SelectItem>
          </SelectContent>
        </Select>
      </FilterBar>

      <DataTable
        columns={columns}
        data={filtered}
        emptyTitle="No matching strategies"
        emptyDescription="Create a strategy in Strategy Lab or adjust your filters."
      />

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="border-border bg-surface sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">Quick Add Strategy</DialogTitle>
            <DialogDescription className="text-xs">
              Persists a draft strategy in <strong>{activeWorkspace.name}</strong> via the FastAPI backend.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleQuickCreate} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="qa-strategy-name" className="text-xs">Strategy Name</Label>
              <Input
                id="qa-strategy-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Dual EMA Swing"
                className="h-8 bg-surface-2 text-xs"
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1.5">
                <Label htmlFor="qa-engine-key" className="text-xs">Engine Key</Label>
                <Select value={strategyKey} onValueChange={setStrategyKey}>
                  <SelectTrigger id="qa-engine-key" aria-label="Engine Key" className="h-8 bg-surface-2 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ema_crossover">EMA Crossover</SelectItem>
                    <SelectItem value="rsi_mean_reversion">RSI Mean Reversion</SelectItem>
                    <SelectItem value="bollinger_reversal">Bollinger Reversal</SelectItem>
                    <SelectItem value="macd_momentum">MACD Momentum</SelectItem>
                    <SelectItem value="donchian_breakout">Donchian Breakout</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="qa-category" className="text-xs">Category</Label>
                <Select value={cat} onValueChange={setCat}>
                  <SelectTrigger id="qa-category" aria-label="Category" className="h-8 bg-surface-2 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Momentum">Momentum</SelectItem>
                    <SelectItem value="Mean Reversion">Mean Reversion</SelectItem>
                    <SelectItem value="Trend Following">Trend Following</SelectItem>
                    <SelectItem value="Breakout">Breakout</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1.5">
                <Label htmlFor="qa-universe" className="text-xs">Universe (NSE IDs)</Label>
                <Input
                  id="qa-universe"
                  value={universe}
                  onChange={(e) => setUniverse(e.target.value)}
                  className="h-8 bg-surface-2 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="qa-timeframe" className="text-xs">Timeframe</Label>
                <Select value={timeframe} onValueChange={setTimeframe}>
                  <SelectTrigger id="qa-timeframe" aria-label="Timeframe" className="h-8 bg-surface-2 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1d">1d</SelectItem>
                    <SelectItem value="1h">1h</SelectItem>
                    <SelectItem value="15m">15m</SelectItem>
                  </SelectContent>
                </Select>
              </div>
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
