"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Copy, LineChart as LineChartIcon, Play, Store } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";

import { PageHeader } from "@/components/layout/page-header";
import { ActionClarityBar } from "@/components/shared/action-clarity";
import { FilterBar } from "@/components/shared/filter-bar";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { quantEdgeApi } from "@/lib/api-client";
import { formatMoney } from "@/lib/format";

interface TemplateItem {
  id: string;
  strategy_key: string;
  name: string;
  category: string;
  status: string;
  engine?: string;
  backtestable: boolean;
  indicators: string[];
  timeframes: string[];
  risk_profile: string;
  entry_logic: string;
  exit_logic: string;
  description: string;
}

type PayoffResult = Awaited<ReturnType<typeof quantEdgeApi.analyzeOptionsStrategy>>;

const CATS = ["All", "Trend Following", "Momentum", "Mean Reversion", "Breakout", "Statistical", "Options"];

export default function StrategyMarketplacePage() {
  const router = useRouter();
  const [templates, setTemplates] = React.useState<TemplateItem[]>([]);
  const [category, setCategory] = React.useState("All");
  const [search, setSearch] = React.useState("");

  // Options Payoff Analyzer Modal
  const [optionsOpen, setOptionsOpen] = React.useState(false);
  const [activeOptKey, setActiveOptKey] = React.useState("iron_condor");
  const [optSpot, setOptSpot] = React.useState(24500);
  const [optExpiry, setOptExpiry] = React.useState(14);
  const [optIv, setOptIv] = React.useState(16);
  const [payoff, setPayoff] = React.useState<PayoffResult | null>(null);
  const [optBusy, setOptBusy] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    quantEdgeApi
      .getMarketplaceTemplates()
      .then((d) => {
        if (active && d?.templates) setTemplates(d.templates as unknown as TemplateItem[]);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return templates.filter(
      (t) =>
        (category === "All" || t.category === category) &&
        (!q || t.name.toLowerCase().includes(q) || t.description.toLowerCase().includes(q)),
    );
  }, [templates, category, search]);

  const runOptionsAnalysis = React.useCallback(
    async (key: string, spot: number, expiry: number, ivPct: number) => {
      setOptBusy(true);
      try {
        const res = await quantEdgeApi.analyzeOptionsStrategy({
          strategy_key: key,
          spot,
          expiry_days: expiry,
          iv: ivPct / 100,
          lot_size: 75,
        });
        setPayoff(res);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Failed to analyze options strategy");
      } finally {
        setOptBusy(false);
      }
    },
    [],
  );

  const openOptionsAnalyzer = (tpl: TemplateItem) => {
    setActiveOptKey(tpl.strategy_key);
    setOptionsOpen(true);
    void runOptionsAnalysis(tpl.strategy_key, optSpot, optExpiry, optIv);
  };

  const handleClone = async (tpl: TemplateItem) => {
    try {
      const data = await quantEdgeApi.cloneMarketplaceTemplate(tpl.id);
      toast.success(`Cloned "${data.name}" into your workspace Strategy Library`);
      router.push("/strategies");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Clone failed");
    }
  };

  const operationalCount = templates.filter((t) => t.status === "OPERATIONAL").length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Strategy Marketplace"
        description="Complete catalogue of systematic equity, statistical and analytical options strategies — every template is interactive and runnable."
        badge={
          <StatusBadge
            label={`${operationalCount} / ${templates.length} Operational`}
            tone="positive"
            dot
          />
        }
      />

      <ActionClarityBar
        dataLabel="All Templates Interactive · Zero Code Needed"
        dataTone="positive"
        items={[
          { action: "Clone to Library", outcome: "Copies template into /strategies to customize or deploy" },
          { action: "Backtest", outcome: "Opens Backtesting Studio pre-loaded with this strategy & runs it" },
          { action: "Payoff & Greeks", outcome: "Opens interactive Black-Scholes expiry payoff & Greeks simulator" },
        ]}
      />

      <div className="overflow-x-auto pb-1">
        <div
          role="group"
          aria-label="Filter strategy templates by category"
          className="inline-flex h-9 items-center gap-1 rounded-lg bg-surface-2 p-1"
        >
          {CATS.map((c) => {
            const active = category === c;
            return (
              <button
                key={c}
                type="button"
                aria-pressed={active}
                onClick={() => setCategory(c)}
                className={`inline-flex h-7 shrink-0 items-center rounded-md px-2.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  active
                    ? "bg-surface text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {c}
              </button>
            );
          })}
        </div>
      </div>

      <FilterBar search={search} onSearchChange={setSearch} placeholder="Search templates by name or logic..." />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {filtered.map((t) => {
          const isOptions = t.engine === "options_payoff" || t.category === "Options";
          return (
            <Card key={t.id} className="flex flex-col justify-between border-border bg-card transition-all duration-150 hover:border-primary/40">
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                  <CardTitle className="flex items-center gap-1.5 text-sm font-semibold">
                    <Store className="size-3.5 text-primary" />
                    {t.name}
                  </CardTitle>
                  <StatusBadge label={t.status} tone="positive" dot />
                </div>
                <CardDescription className="text-xs">{t.description}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5 text-xs">
                <div className="space-y-1 rounded border border-border/60 bg-surface-2/40 p-2.5 text-[11px]">
                  <div><strong className="text-foreground">Entry:</strong> {t.entry_logic}</div>
                  <div><strong className="text-foreground">Exit:</strong> {t.exit_logic}</div>
                  <div className="text-subtle"><strong className="text-muted-foreground">Risk:</strong> {t.risk_profile}</div>
                </div>
                {isOptions ? (
                  <div className="grid grid-cols-2 gap-2">
                    <Button size="sm" onClick={() => openOptionsAnalyzer(t)} className="text-xs">
                      <LineChartIcon className="size-3.5" />
                      Payoff &amp; Greeks
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => void handleClone(t)} className="text-xs">
                      <Copy className="size-3.5" />
                      Clone
                    </Button>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <Button size="sm" onClick={() => void handleClone(t)} className="text-xs">
                      <Copy className="size-3.5" />
                      Clone to Library
                    </Button>
                    <Button size="sm" variant="outline" asChild className="text-xs">
                      <Link href={`/backtesting?strategy=${encodeURIComponent(t.strategy_key)}`}>
                        <Play className="size-3.5" />
                        Backtest
                      </Link>
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Interactive Options Payoff & Greeks Modal */}
      <Dialog open={optionsOpen} onOpenChange={setOptionsOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto border-border bg-surface sm:max-w-3xl">
          <DialogHeader>
            <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
              <DialogTitle className="flex items-center gap-2 text-base">
                {payoff?.strategy_name ?? activeOptKey}
                <StatusBadge label="ANALYTICAL_BLACK_SCHOLES" tone="info" />
              </DialogTitle>
              <Button variant="outline" size="xs" asChild>
                <Link href="/options">Open Options Terminal</Link>
              </Button>
            </div>
            <DialogDescription className="text-xs">
              {payoff?.disclaimer ?? "Theoretical Black-Scholes expiry payoff curve, margin estimate and net Greeks."}
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="space-y-1">
              <Label htmlFor="opt-spot" className="text-[11px]">Underlying Spot (₹)</Label>
              <Input
                id="opt-spot"
                type="number"
                value={optSpot}
                onChange={(e) => setOptSpot(Number(e.target.value) || 24500)}
                className="h-8 bg-surface-2 text-xs num"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="opt-expiry" className="text-[11px]">Days to Expiry</Label>
              <Input
                id="opt-expiry"
                type="number"
                min={1}
                max={180}
                value={optExpiry}
                onChange={(e) => setOptExpiry(Math.max(1, Number(e.target.value) || 14))}
                className="h-8 bg-surface-2 text-xs num"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="opt-iv" className="text-[11px]">Implied Vol (%)</Label>
              <Input
                id="opt-iv"
                type="number"
                min={5}
                max={120}
                value={optIv}
                onChange={(e) => setOptIv(Math.max(5, Number(e.target.value) || 16))}
                className="h-8 bg-surface-2 text-xs num"
              />
            </div>
            <div className="flex items-end">
              <Button
                size="sm"
                className="w-full"
                disabled={optBusy}
                onClick={() => void runOptionsAnalysis(activeOptKey, optSpot, optExpiry, optIv)}
              >
                {optBusy ? "Computing..." : "Recalculate"}
              </Button>
            </div>
          </div>

          {payoff && (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="rounded border border-border bg-surface-2/60 p-2.5">
                  <div className="text-[10px] text-subtle uppercase">Max Profit (Lot)</div>
                  <div className="mt-1 font-semibold text-positive num">
                    {formatMoney(payoff.max_profit_inr, { decimals: 0, signed: true })}
                  </div>
                </div>
                <div className="rounded border border-border bg-surface-2/60 p-2.5">
                  <div className="text-[10px] text-subtle uppercase">Max Loss (Lot)</div>
                  <div className="mt-1 font-semibold text-negative num">
                    {formatMoney(payoff.max_loss_inr, { decimals: 0, signed: true })}
                  </div>
                </div>
                <div className="rounded border border-border bg-surface-2/60 p-2.5">
                  <div className="text-[10px] text-subtle uppercase">Est. Margin</div>
                  <div className="mt-1 font-semibold text-foreground num">
                    {formatMoney(payoff.estimated_margin_inr, { decimals: 0 })}
                  </div>
                </div>
                <div className="rounded border border-border bg-surface-2/60 p-2.5">
                  <div className="text-[10px] text-subtle uppercase">Breakeven(s)</div>
                  <div className="mt-1 font-semibold text-foreground num">
                    {payoff.breakevens.length ? payoff.breakevens.map((b) => `₹${b}`).join(", ") : "—"}
                  </div>
                </div>
              </div>

              <div className="h-56 w-full rounded border border-border bg-background/50 p-2">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={payoff.payoff_curve}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(165,180,199,0.12)" />
                    <XAxis dataKey="spot" tick={{ fontSize: 10, fill: "#A5B4C7" }} />
                    <YAxis tick={{ fontSize: 10, fill: "#A5B4C7" }} />
                    <ReferenceLine y={0} stroke="#718096" strokeDasharray="3 3" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#131F30",
                        borderColor: "#27364B",
                        fontSize: "11px",
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="pnl_inr"
                      name="Expiry P&L (₹)"
                      stroke="#54D6C4"
                      fill="rgba(84,214,196,0.18)"
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              <div className="grid grid-cols-4 gap-2 text-center">
                <div className="rounded border border-border/60 bg-surface-2/40 p-2">
                  <div className="text-[10px] text-subtle">Net Delta</div>
                  <div className="font-mono font-semibold text-foreground">{payoff.net_greeks.delta}</div>
                </div>
                <div className="rounded border border-border/60 bg-surface-2/40 p-2">
                  <div className="text-[10px] text-subtle">Net Gamma</div>
                  <div className="font-mono font-semibold text-foreground">{payoff.net_greeks.gamma}</div>
                </div>
                <div className="rounded border border-border/60 bg-surface-2/40 p-2">
                  <div className="text-[10px] text-subtle">Daily Theta</div>
                  <div className="font-mono font-semibold text-foreground">{payoff.net_greeks.theta_daily}</div>
                </div>
                <div className="rounded border border-border/60 bg-surface-2/40 p-2">
                  <div className="text-[10px] text-subtle">Vega (1%)</div>
                  <div className="font-mono font-semibold text-foreground">{payoff.net_greeks.vega_1pct}</div>
                </div>
              </div>

              <div className="overflow-x-auto rounded border border-border">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-surface-2/60 text-subtle uppercase">
                    <tr>
                      <th className="px-2.5 py-1.5">Action</th>
                      <th className="px-2.5 py-1.5">Leg</th>
                      <th className="px-2.5 py-1.5 text-right">Strike</th>
                      <th className="px-2.5 py-1.5 text-right">Entry (₹)</th>
                      <th className="px-2.5 py-1.5 text-right">Delta</th>
                      <th className="px-2.5 py-1.5 text-right">Theta/d</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {payoff.legs.map((lg, i) => (
                      <tr key={i}>
                        <td className="px-2.5 py-1.5 font-semibold">{lg.action}</td>
                        <td className="px-2.5 py-1.5">{lg.instrument_type}</td>
                        <td className="px-2.5 py-1.5 text-right num">₹{lg.strike}</td>
                        <td className="px-2.5 py-1.5 text-right num">₹{lg.entry_price}</td>
                        <td className="px-2.5 py-1.5 text-right num">{lg.delta}</td>
                        <td className="px-2.5 py-1.5 text-right num">{lg.theta_daily}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
