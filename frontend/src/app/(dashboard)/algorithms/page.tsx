"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, Calculator, Cpu } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/layout/page-header";
import { FilterBar } from "@/components/shared/filter-bar";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { quantEdgeApi } from "@/lib/api-client";

interface AlgoItem {
  id: string;
  name: string;
  category: string;
  kind: string;
  status: string;
  warmup_bars: number;
  description: string;
}

const CATEGORIES = ["All", "Trend", "Momentum", "Mean Reversion", "Volatility", "Volume", "Statistical", "Options Analytics"];

export default function AlgorithmLibraryPage() {
  const [items, setItems] = React.useState<AlgoItem[]>([]);
  const [category, setCategory] = React.useState("All");
  const [search, setSearch] = React.useState("");

  // Interactive Black-Scholes Greeks & Option Chain Calculator
  const [spot, setSpot] = React.useState(24500);
  const [strike, setStrike] = React.useState(24500);
  const [expiryDays, setExpiryDays] = React.useState(14);
  const [ivPct, setIvPct] = React.useState(16);
  const [optionType, setOptionType] = React.useState<"CE" | "PE">("CE");
  const [greeks, setGreeks] = React.useState<Awaited<ReturnType<typeof quantEdgeApi.computeOptionGreeks>> | null>(null);
  const [chain, setChain] = React.useState<Awaited<ReturnType<typeof quantEdgeApi.getOptionChain>> | null>(null);

  React.useEffect(() => {
    let active = true;
    quantEdgeApi
      .getAlgorithmsCatalogue()
      .then((d) => {
        if (active && d?.algorithms) setItems(d.algorithms as unknown as AlgoItem[]);
      })
      .catch(() => {});
    quantEdgeApi
      .getOptionChain("NSE:NIFTY50", 14, 0.16)
      .then((c) => {
        if (active) setChain(c);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const calcGreeks = async () => {
    try {
      const [g, c] = await Promise.all([
        quantEdgeApi.computeOptionGreeks({
          spot,
          strike,
          expiry_days: expiryDays,
          volatility: ivPct / 100,
          option_type: optionType,
        }),
        quantEdgeApi.getOptionChain("NSE:NIFTY50", expiryDays, ivPct / 100),
      ]);
      setGreeks(g);
      setChain(c);
      toast.success("Computed Black-Scholes Greeks & analytical option chain");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to compute Greeks");
    }
  };

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter(
      (i) =>
        (category === "All" || i.category === category) &&
        (!q || i.name.toLowerCase().includes(q) || i.description.toLowerCase().includes(q)),
    );
  }, [items, category, search]);

  const operationalCount = items.filter((i) => i.status === "OPERATIONAL").length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Algorithm & Indicator Library"
        description="Complete causal library of technical indicators, Engle-Granger cointegration, statistical methods and Black-Scholes options analytics."
        badge={<StatusBadge label={`${operationalCount} / ${items.length} Operational`} tone="positive" dot />}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link href="/options">
                Options Terminal
                <ArrowUpRight className="size-3.5" />
              </Link>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <Link href="/strategy-lab">
                Strategy Lab
                <ArrowUpRight className="size-3.5" />
              </Link>
            </Button>
            <Button size="sm" asChild>
              <Link href="/backtesting">
                Backtesting
                <ArrowUpRight className="size-3.5" />
              </Link>
            </Button>
          </div>
        }
      />

      <div className="overflow-x-auto pb-1">
        <div
          role="group"
          aria-label="Filter algorithms by category"
          className="inline-flex h-9 items-center gap-1 rounded-lg bg-surface-2 p-1"
        >
          {CATEGORIES.map((c) => {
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

      <FilterBar search={search} onSearchChange={setSearch} placeholder="Search indicators, statistical methods..." />

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {filtered.map((a) => {
          const targetHref =
            a.category === "Options Analytics"
              ? "/options"
              : a.category === "Statistical"
                ? "/research"
                : "/strategy-lab";
          const targetLabel =
            a.category === "Options Analytics"
              ? "Options Lab"
              : a.category === "Statistical"
                ? "Quant Research"
                : "Use in Builder";
          return (
            <Card key={a.id} className="border-border bg-card transition-all duration-150 hover:border-primary/40">
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                  <CardTitle className="flex items-center gap-1.5 text-sm font-semibold">
                    <Cpu className="size-3.5 text-primary" />
                    {a.name}
                  </CardTitle>
                  <StatusBadge label={a.status} tone="positive" dot />
                </div>
                <CardDescription className="text-xs">{a.description}</CardDescription>
              </CardHeader>
              <CardContent className="flex items-center justify-between gap-2 text-[11px] text-subtle">
                <span className="truncate">
                  {a.category} · {a.kind} · Warm-up {a.warmup_bars}
                </span>
                <Link
                  href={targetHref}
                  className="inline-flex shrink-0 items-center gap-0.5 font-medium text-primary hover:underline"
                >
                  {targetLabel}
                  <ArrowUpRight className="size-3" />
                </Link>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Interactive Black-Scholes Greeks & Analytical Option Chain */}
      <Card className="border-border bg-card">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <Calculator className="size-4 text-primary" />
                Black-Scholes Greeks Calculator &amp; Analytical Option Chain
              </CardTitle>
              <CardDescription className="text-xs">
                Exact European pricing, Greeks, PCR and Max Pain (ANALYTICAL_BLACK_SCHOLES — illustrative OI)
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {chain && (
                <StatusBadge label={`PCR (OI): ${chain.pcr_oi} · Max Pain: ₹${chain.max_pain_strike}`} tone="info" />
              )}
              <Link href="/options" className="inline-flex items-center gap-0.5 text-xs font-medium text-primary hover:underline">
                Full Options Terminal
                <ArrowUpRight className="size-3" />
              </Link>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-6">
            <div className="space-y-1">
              <Label htmlFor="bs-spot" className="text-[11px]">Spot (₹)</Label>
              <Input id="bs-spot" type="number" value={spot} onChange={(e) => setSpot(Number(e.target.value) || 24500)} className="h-8 bg-surface-2 text-xs num" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="bs-strike" className="text-[11px]">Strike (₹)</Label>
              <Input id="bs-strike" type="number" value={strike} onChange={(e) => setStrike(Number(e.target.value) || 24500)} className="h-8 bg-surface-2 text-xs num" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="bs-expiry" className="text-[11px]">Expiry (Days)</Label>
              <Input id="bs-expiry" type="number" value={expiryDays} onChange={(e) => setExpiryDays(Math.max(1, Number(e.target.value) || 14))} className="h-8 bg-surface-2 text-xs num" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="bs-iv" className="text-[11px]">IV (%)</Label>
              <Input id="bs-iv" type="number" value={ivPct} onChange={(e) => setIvPct(Math.max(5, Number(e.target.value) || 16))} className="h-8 bg-surface-2 text-xs num" />
            </div>
            <div className="space-y-1">
              <Label htmlFor="bs-type" className="text-[11px]">Type</Label>
              <Select value={optionType} onValueChange={(v) => setOptionType(v as "CE" | "PE")}>
                <SelectTrigger id="bs-type" className="h-8 bg-surface-2 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="CE">Call (CE)</SelectItem>
                  <SelectItem value="PE">Put (PE)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-end">
              <Button size="sm" className="w-full" onClick={() => void calcGreeks()}>
                Compute
              </Button>
            </div>
          </div>

          {greeks && (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              <div className="rounded border border-border bg-surface-2/60 p-2">
                <div className="text-[10px] text-subtle">Price ({greeks.option_type})</div>
                <div className="font-semibold text-primary num">₹{greeks.price}</div>
              </div>
              <div className="rounded border border-border bg-surface-2/60 p-2">
                <div className="text-[10px] text-subtle">Delta</div>
                <div className="font-semibold num">{greeks.delta}</div>
              </div>
              <div className="rounded border border-border bg-surface-2/60 p-2">
                <div className="text-[10px] text-subtle">Gamma</div>
                <div className="font-semibold num">{greeks.gamma}</div>
              </div>
              <div className="rounded border border-border bg-surface-2/60 p-2">
                <div className="text-[10px] text-subtle">Theta / day</div>
                <div className="font-semibold num">{greeks.theta_daily}</div>
              </div>
              <div className="rounded border border-border bg-surface-2/60 p-2">
                <div className="text-[10px] text-subtle">Vega (1%)</div>
                <div className="font-semibold num">{greeks.vega_1pct}</div>
              </div>
              <div className="rounded border border-border bg-surface-2/60 p-2">
                <div className="text-[10px] text-subtle">Rho (1%)</div>
                <div className="font-semibold num">{greeks.rho_1pct}</div>
              </div>
            </div>
          )}

          {chain && (
            <div className="overflow-x-auto rounded border border-border">
              <table className="w-full text-right text-[11px]">
                <thead className="bg-surface-2/60 text-subtle uppercase">
                  <tr>
                    <th className="px-2 py-1.5">CE OI</th>
                    <th className="px-2 py-1.5">CE Delta</th>
                    <th className="px-2 py-1.5">CE Price</th>
                    <th className="px-2 py-1.5 text-center">Strike (IV%)</th>
                    <th className="px-2 py-1.5">PE Price</th>
                    <th className="px-2 py-1.5">PE Delta</th>
                    <th className="px-2 py-1.5">PE OI</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40">
                  {chain.chain.map((row) => (
                    <tr key={row.strike} className={row.strike === chain.atm_strike ? "bg-primary/8 font-semibold" : ""}>
                      <td className="px-2 py-1.5 text-muted-foreground num">{row.ce.oi.toLocaleString("en-IN")}</td>
                      <td className="px-2 py-1.5 num">{row.ce.delta}</td>
                      <td className="px-2 py-1.5 text-positive num">₹{row.ce.price}</td>
                      <td className="px-2 py-1.5 text-center font-mono">
                        ₹{row.strike} <span className="text-[10px] text-subtle">({row.iv_pct}%)</span>
                      </td>
                      <td className="px-2 py-1.5 text-negative num">₹{row.pe.price}</td>
                      <td className="px-2 py-1.5 num">{row.pe.delta}</td>
                      <td className="px-2 py-1.5 text-muted-foreground num">{row.pe.oi.toLocaleString("en-IN")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
