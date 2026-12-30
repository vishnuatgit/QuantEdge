"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, BookOpenCheck, FlaskConical, NotebookPen, Play, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { EquityCurveChart } from "@/components/charts/equity-curve-chart";
import { PageHeader } from "@/components/layout/page-header";
import { useQuantEdge } from "@/components/providers/quantedge-store";
import { FilterBar } from "@/components/shared/filter-bar";
import { MetricCard } from "@/components/shared/metric-card";
import { StatusBadge } from "@/components/shared/status-badge";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { quantEdgeApi, type MlWalkForwardResponse } from "@/lib/api-client";
import { formatDate, formatPercent, formatRatio } from "@/lib/format";

interface NoteItem {
  id: string;
  title: string;
  summary: string;
  author: string;
  status: string;
  tags: string[];
  findings: string[];
  cells: number;
  updated_at: string;
}

const PAIRS_SYMBOLS = [
  "NSE:HDFCBANK",
  "NSE:ICICIBANK",
  "NSE:AXISBANK",
  "NSE:SBIN",
  "NSE:INFY",
  "NSE:TCS",
  "NSE:WIPRO",
  "NSE:RELIANCE",
];

export default function ResearchWorkspacePage() {
  const { activeWorkspace, activeUserId } = useQuantEdge();
  const [notes, setNotes] = React.useState<NoteItem[]>([]);
  const [search, setSearch] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const [title, setTitle] = React.useState("");
  const [summary, setSummary] = React.useState("");
  const [tags, setTags] = React.useState("factor, equities");
  const [finding, setFinding] = React.useState("");

  // Interactive Cointegration & 2-Leg Pairs Backtester
  const [symA, setSymA] = React.useState("NSE:HDFCBANK");
  const [symB, setSymB] = React.useState("NSE:ICICIBANK");
  const [providerId, setProviderId] = React.useState("quantedge_sample");
  const [coint, setCoint] = React.useState<Awaited<ReturnType<typeof quantEdgeApi.getPairsAnalysis>> | null>(null);
  const [pairsBt, setPairsBt] = React.useState<Awaited<ReturnType<typeof quantEdgeApi.runPairsBacktest>> | null>(null);
  const [pairsBusy, setPairsBusy] = React.useState(false);

  // Purged Walk-Forward ML Signal Lab state
  const [mlInstrument, setMlInstrument] = React.useState("NSE:RELIANCE");
  const [mlFolds, setMlFolds] = React.useState("4");
  const [mlEmbargo, setMlEmbargo] = React.useState("5");
  const [mlBusy, setMlBusy] = React.useState(false);
  const [mlResult, setMlResult] = React.useState<MlWalkForwardResponse | null>(null);

  const runMlLab = async () => {
    setMlBusy(true);
    try {
      const res = await quantEdgeApi.runMlWalkforward({
        instrument_id: mlInstrument,
        provider_id: providerId,
        n_folds: Math.max(2, Math.min(8, Number(mlFolds) || 4)),
        embargo_bars: Math.max(0, Math.min(30, Number(mlEmbargo) || 5)),
      });
      setMlResult(res);
      toast.success(`ML Walk-Forward completed for ${mlInstrument} (${res.n_folds} purged folds)`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "ML Walk-Forward failed");
    } finally {
      setMlBusy(false);
    }
  };

  const loadNotes = React.useCallback(async () => {
    try {
      const res = await quantEdgeApi.listResearchNotes();
      setNotes(res.notes);
    } catch {
      // Offline graceful ignore
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    quantEdgeApi
      .listResearchNotes()
      .then((res) => {
        if (active) setNotes(res.notes);
      })
      .catch(() => {});
    quantEdgeApi
      .getPairsAnalysis("NSE:HDFCBANK", "NSE:ICICIBANK", "quantedge_sample")
      .then((res) => {
        if (active) setCoint(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [activeWorkspace.id, activeUserId]);

  const runCointegration = async () => {
    setPairsBusy(true);
    try {
      const [stats, bt] = await Promise.all([
        quantEdgeApi.getPairsAnalysis(symA, symB, providerId),
        quantEdgeApi.runPairsBacktest({ symbol_a: symA, symbol_b: symB, provider_id: providerId }),
      ]);
      setCoint(stats);
      setPairsBt(bt);
      toast.success(`Pairs analysis & 2-leg backtest completed (${symA} / ${symB})`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Pairs analysis failed");
    } finally {
      setPairsBusy(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    try {
      await quantEdgeApi.createResearchNote({
        title: title.trim(),
        summary: summary.trim() || "Quantitative hypothesis note.",
        tags: tags.split(",").map((t) => t.trim()).filter(Boolean),
        findings: finding.trim() ? [finding.trim()] : ["Initial hypothesis logged for review."],
        status: "in-progress",
      });
      toast.success(`Saved research note in ${activeWorkspace.name}`);
      setTitle("");
      setSummary("");
      setFinding("");
      setOpen(false);
      await loadNotes();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Permission denied or failed");
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await quantEdgeApi.deleteResearchNote(id);
      toast.info("Deleted research note");
      await loadNotes();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete note");
    }
  };

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return notes.filter(
      (n) =>
        !q ||
        n.title.toLowerCase().includes(q) ||
        n.summary.toLowerCase().includes(q) ||
        n.tags.some((t) => t.toLowerCase().includes(q)),
    );
  }, [notes, search]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Quant Research Workspace"
        description="Interactive Engle-Granger cointegration lab, 2-leg market-neutral pairs backtester, and workspace-persisted research notes."
        badge={<StatusBadge label="Backend-Persisted Lab" tone="info" dot />}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link href={`/markets?symbol=${encodeURIComponent(symA)}`}>
                Spot Chart
                <ArrowUpRight className="size-3.5" />
              </Link>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <Link href={`/backtesting?symbol=${encodeURIComponent(mlInstrument)}`}>
                Backtesting
                <ArrowUpRight className="size-3.5" />
              </Link>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <Link href={`/execution?symbol=${encodeURIComponent(mlInstrument)}`}>
                Paper Trade
                <ArrowUpRight className="size-3.5" />
              </Link>
            </Button>
            <Button size="sm" onClick={() => setOpen(true)}>
              <Plus className="size-3.5" />
              New Research Note
            </Button>
          </div>
        }
      />

      {/* Statistical Cointegration & 2-Leg Pairs Backtester */}
      <Card className="border-border bg-card">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <FlaskConical className="size-4 text-primary" />
                Engle-Granger Cointegration &amp; 2-Leg Pairs Backtester
              </CardTitle>
              <CardDescription className="text-xs">
                Runs OLS hedge ratio, ADF residual stationarity test, Ornstein-Uhlenbeck half-life, and causal long/short spread backtest.
              </CardDescription>
            </div>
            <Button size="sm" onClick={() => void runCointegration()} disabled={pairsBusy}>
              <Play className="size-3.5" />
              {pairsBusy ? "Computing..." : "Test & Backtest Pair"}
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="pairs-sym-a" className="text-[11px]">Leg A (Long Spread)</Label>
              <Select value={symA} onValueChange={setSymA}>
                <SelectTrigger id="pairs-sym-a" className="h-8 bg-surface-2 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>{PAIRS_SYMBOLS.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="pairs-sym-b" className="text-[11px]">Leg B (Hedge Leg)</Label>
              <Select value={symB} onValueChange={setSymB}>
                <SelectTrigger id="pairs-sym-b" className="h-8 bg-surface-2 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>{PAIRS_SYMBOLS.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="pairs-provider" className="text-[11px]">Dataset Source</Label>
              <Select value={providerId} onValueChange={setProviderId}>
                <SelectTrigger id="pairs-provider" className="h-8 bg-surface-2 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="quantedge_sample">Sample Dataset (SIMULATED)</SelectItem>
                  <SelectItem value="csv_imported">Kaggle NSE Split-Adj (IMPORTED)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {coint && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <MetricCard label="OLS Hedge Ratio (β)" value={coint.hedge_ratio.toFixed(4)} sublabel={`Corr ${coint.correlation.toFixed(3)}`} />
              <MetricCard label="ADF t-Statistic" value={coint.adf_t_stat.toFixed(3)} sublabel={`5% crit: ${coint.critical_5pct}`} deltaTone={coint.is_cointegrated_5pct ? "positive" : "neutral"} delta={coint.is_cointegrated_5pct ? "Cointegrated (5%)" : "Not stationary"} />
              <MetricCard label="Latest Spread Z" value={coint.latest_zscore.toFixed(2)} sublabel={coint.half_life_days ? `Half-life ~${coint.half_life_days}d` : "Non-reverting"} />
              <MetricCard
                label="2-Leg BT Return / Sharpe"
                value={pairsBt ? formatPercent(pairsBt.metrics.total_return ?? 0) : "Click Run"}
                sublabel={pairsBt ? `Sharpe ${formatRatio(pairsBt.metrics.sharpe_ratio ?? 0)} · ${pairsBt.trades.length} trades` : "Market-neutral spread"}
              />
            </div>
          )}

          {pairsBt && pairsBt.equity_curve.length > 0 && (
            <div className="space-y-1">
              <EquityCurveChart data={pairsBt.equity_curve} currency="INR" showBenchmark height={230} />
              <p className="text-[11px] text-subtle">{pairsBt.disclaimer}</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Purged Walk-Forward ML Signal Lab */}
      <Card className="border-border bg-card">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <FlaskConical className="size-4 text-primary" />
                ML Walk-Forward Signal Lab (Purged Time-Series CV)
              </CardTitle>
              <CardDescription className="text-xs">
                Causal 7-feature L2 Logistic Regression with expanding windows &amp; embargo purge gap to prevent look-ahead leakage
              </CardDescription>
            </div>
            <Button size="sm" onClick={() => void runMlLab()} disabled={mlBusy}>
              <Play className="size-3.5" />
              {mlBusy ? "Training..." : "Run Purged Walk-Forward"}
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="ml-instrument" className="text-xs">Instrument</Label>
              <Select value={mlInstrument} onValueChange={setMlInstrument}>
                <SelectTrigger id="ml-instrument" aria-label="ML lab instrument" className="h-8 bg-surface-2 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAIRS_SYMBOLS.map((s) => (
                    <SelectItem key={s} value={s}>{s}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="ml-folds" className="text-xs">Purged Folds</Label>
              <Input id="ml-folds" type="number" min={2} max={8} value={mlFolds} onChange={(e) => setMlFolds(e.target.value)} className="h-8 bg-surface-2 text-xs num" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="ml-embargo" className="text-xs">Embargo Gap (Bars)</Label>
              <Input id="ml-embargo" type="number" min={0} max={30} value={mlEmbargo} onChange={(e) => setMlEmbargo(e.target.value)} className="h-8 bg-surface-2 text-xs num" />
            </div>
          </div>

          {mlResult && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <MetricCard label="OOS Accuracy" value={`${(mlResult.metrics.oos_accuracy * 100).toFixed(1)}%`} sublabel={`Precision ${(mlResult.metrics.oos_precision * 100).toFixed(0)}% · Recall ${(mlResult.metrics.oos_recall * 100).toFixed(0)}%`} />
                <MetricCard label="Information Coeff (IC)" value={mlResult.metrics.information_coefficient.toFixed(3)} sublabel={`${mlResult.metrics.oos_bars} OOS bars`} />
                <MetricCard label="OOS Strategy Return" value={formatPercent(mlResult.metrics.oos_strategy_return)} sublabel={`B&H ${formatPercent(mlResult.metrics.oos_benchmark_return)}`} deltaTone={mlResult.metrics.oos_strategy_return >= 0 ? "positive" : "negative"} />
                <MetricCard label="OOS Sharpe Ratio" value={mlResult.metrics.oos_sharpe.toFixed(2)} sublabel={`${mlResult.n_folds} folds · ${mlResult.embargo_bars}d embargo`} />
              </div>

              <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
                <div className="space-y-2 xl:col-span-5">
                  <div className="eyebrow">Feature Importance (Normalized |w|)</div>
                  <div className="space-y-2 rounded-md border border-border/60 bg-surface-2/40 p-3">
                    {mlResult.feature_importance.map((fi) => (
                      <div key={fi.feature} className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="font-mono text-foreground">{fi.feature}</span>
                          <span className="num text-primary">{(fi.importance * 100).toFixed(1)}%</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface">
                          <div className="h-full bg-primary" style={{ width: `${Math.min(100, fi.importance * 100 * 2.2)}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="xl:col-span-7">
                  <EquityCurveChart data={mlResult.equity_curve} currency="INR" showBenchmark height={230} />
                </div>
              </div>
              <p className="text-[11px] text-subtle">{mlResult.disclaimer}</p>
            </div>
          )}
        </CardContent>
      </Card>

      <FilterBar search={search} onSearchChange={setSearch} placeholder="Search workspace research notes..." />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {filtered.map((nb) => (
          <Card key={nb.id} className="border-border bg-card">
            <CardHeader className="pb-2">
              <div className="flex items-start justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                  <NotebookPen className="size-4 shrink-0 text-primary" />
                  {nb.title}
                </CardTitle>
                <div className="flex items-center gap-1.5">
                  <StatusBadge label={nb.status} tone={nb.status === "published" ? "positive" : nb.status === "review" ? "warning" : "info"} />
                  <Button variant="ghost" size="icon-xs" aria-label={`Delete research note ${nb.title}`} onClick={() => void handleDelete(nb.id)}>
                    <Trash2 className="size-3.5 text-subtle hover:text-negative" />
                  </Button>
                </div>
              </div>
              <CardDescription className="text-xs">{nb.summary}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="space-y-1.5 rounded-md border border-border/60 bg-surface-2/40 p-2.5">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-foreground">
                  <BookOpenCheck className="size-3.5 text-primary" />
                  Key Findings
                </div>
                <ul className="list-disc space-y-1 pl-4 text-[11px] text-muted-foreground">
                  {nb.findings.map((f, idx) => <li key={idx}>{f}</li>)}
                </ul>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {nb.tags.map((t) => (
                    <span key={t} className="rounded bg-surface-2 px-2 py-0.5 font-mono text-[10px] text-muted-foreground">#{t}</span>
                  ))}
                </div>
                <span className="text-[11px] text-subtle">
                  {nb.author} · {nb.cells} cells · {formatDate(nb.updated_at)}
                </span>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="border-border bg-surface sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">New Research Note</DialogTitle>
            <DialogDescription className="text-xs">Persisted in workspace <strong>{activeWorkspace.name}</strong>.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-3">
            <div className="space-y-1">
              <Label className="text-xs">Title</Label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} className="h-8 bg-surface-2 text-xs" required />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Summary</Label>
              <Textarea rows={2} value={summary} onChange={(e) => setSummary(e.target.value)} className="bg-surface-2 text-xs" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Key Finding</Label>
              <Input value={finding} onChange={(e) => setFinding(e.target.value)} className="h-8 bg-surface-2 text-xs" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Tags (comma separated)</Label>
              <Input value={tags} onChange={(e) => setTags(e.target.value)} className="h-8 bg-surface-2 text-xs" />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="submit" size="sm">Save Note</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
