"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, Calculator, Layers, RefreshCw, TrendingUp } from "lucide-react";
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
import { ActionClarityBar, ActionHint } from "@/components/shared/action-clarity";
import { MetricCard } from "@/components/shared/metric-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { quantEdgeApi } from "@/lib/api-client";
import { formatMoney } from "@/lib/format";

type OptionsView = "chain" | "payoff" | "greeks";
type ChainResult = Awaited<ReturnType<typeof quantEdgeApi.getOptionChain>>;
type PayoffResult = Awaited<ReturnType<typeof quantEdgeApi.analyzeOptionsStrategy>>;
type GreeksResult = Awaited<ReturnType<typeof quantEdgeApi.computeOptionGreeks>>;

const UNDERLYINGS = [
  { id: "NSE:NIFTY50", label: "NIFTY 50 (NSE CSV Spot)" },
  { id: "NSE:NIFTYBANK", label: "NIFTY Bank" },
  { id: "NSE:RELIANCE", label: "RELIANCE" },
  { id: "NSE:HDFCBANK", label: "HDFCBANK" },
];

const STRATEGIES = [
  { key: "iron_condor", label: "Iron Condor" },
  { key: "bull_call_spread", label: "Bull Call Spread" },
  { key: "bear_put_spread", label: "Bear Put Spread" },
  { key: "straddle", label: "Long Straddle" },
  { key: "strangle", label: "Short Strangle" },
  { key: "covered_call", label: "Covered Call" },
];

export default function OptionsTerminalPage() {
  const [symbol, setSymbol] = React.useState("NSE:NIFTY50");
  const [expiryDays, setExpiryDays] = React.useState(14);
  const [baseIvPct, setBaseIvPct] = React.useState("16");
  const [view, setView] = React.useState<OptionsView>("chain");
  const [chain, setChain] = React.useState<ChainResult | null>(null);
  const [loading, setLoading] = React.useState(false);

  // Payoff Lab state
  const [strategyKey, setStrategyKey] = React.useState("iron_condor");
  const [payoff, setPayoff] = React.useState<PayoffResult | null>(null);

  // Greeks & IV Solver state
  const [gSpot, setGSpot] = React.useState("25275");
  const [gStrike, setGStrike] = React.useState("25300");
  const [gDays, setGDays] = React.useState("14");
  const [gIv, setGIv] = React.useState("16");
  const [gType, setGType] = React.useState<"CE" | "PE">("CE");
  const [gMktPrice, setGMktPrice] = React.useState("");
  const [greeksRes, setGreeksRes] = React.useState<GreeksResult | null>(null);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const raw = new URLSearchParams(window.location.search).get("symbol");
    if (!raw) return;
    const clean = raw.trim().toUpperCase();
    const normalized = clean.includes(":") ? clean : `NSE:${clean}`;
    const matched = UNDERLYINGS.find((u) => u.id === normalized);
    if (!matched) return;
    const timer = window.setTimeout(() => setSymbol(matched.id), 0);
    return () => window.clearTimeout(timer);
  }, []);

  const loadChain = React.useCallback(async () => {
    setLoading(true);
    try {
      const ivDec = Math.max(0.03, Math.min(1.5, (Number(baseIvPct) || 16) / 100));
      const res = await quantEdgeApi.getOptionChain(symbol, expiryDays, ivDec);
      setChain(res);
      setGSpot(String(Math.round(res.spot)));
      setGStrike(String(Math.round(res.atm_strike)));
    } catch {
      toast.error("Failed to load option chain");
    } finally {
      setLoading(false);
    }
  }, [symbol, expiryDays, baseIvPct]);

  React.useEffect(() => {
    let active = true;
    const ivDec = Math.max(0.03, Math.min(1.5, (Number(baseIvPct) || 16) / 100));
    quantEdgeApi
      .getOptionChain(symbol, expiryDays, ivDec)
      .then((res) => {
        if (!active) return;
        setChain(res);
        setGSpot(String(Math.round(res.spot)));
        setGStrike(String(Math.round(res.atm_strike)));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [symbol, expiryDays, baseIvPct]);

  const spotForPayoff = chain?.spot ?? 25274.85;
  React.useEffect(() => {
    let active = true;
    const ivDec = Math.max(0.03, Math.min(1.5, (Number(baseIvPct) || 16) / 100));
    quantEdgeApi
      .analyzeOptionsStrategy({
        strategy_key: strategyKey,
        spot: spotForPayoff,
        expiry_days: expiryDays,
        iv: ivDec,
        lot_size: chain?.lot_size ?? 75,
      })
      .then((res) => {
        if (active) setPayoff(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [strategyKey, spotForPayoff, expiryDays, baseIvPct, chain?.lot_size]);

  const handleSolveGreeks = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const mktNum = Number(gMktPrice);
      const res = await quantEdgeApi.computeOptionGreeks({
        spot: Number(gSpot) || 25275,
        strike: Number(gStrike) || 25300,
        expiry_days: Math.max(1, Number(gDays) || 14),
        volatility: Math.max(0.01, (Number(gIv) || 16) / 100),
        option_type: gType,
        market_price: mktNum > 0 ? mktNum : undefined,
      });
      setGreeksRes(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Greeks computation failed");
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Options Terminal"
        description="Strike-wise analytical option chain, ATM straddle expected move, Black-Scholes Greeks & IV solver, and multi-leg expiry payoff lab."
        badge={<StatusBadge label="ANALYTICAL_BLACK_SCHOLES" tone="warning" dot />}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <ActionHint tip="Opens the candlestick chart for this underlying instrument in Markets.">
              <Button variant="outline" size="sm" asChild>
                <Link href={`/markets?symbol=${encodeURIComponent(symbol)}`}>
                  Spot Chart
                  <ArrowUpRight className="size-3.5" />
                </Link>
              </Button>
            </ActionHint>
            <ActionHint tip="Opens Execution Center pre-filled with this underlying symbol.">
              <Button variant="outline" size="sm" asChild>
                <Link href={`/execution?symbol=${encodeURIComponent(symbol)}`}>
                  Paper Trade
                  <ArrowUpRight className="size-3.5" />
                </Link>
              </Button>
            </ActionHint>
            <ActionHint tip="Recomputes strike-wise theoretical option premiums, PCR, Max Pain & ATM Straddle using current IV & expiry.">
              <Button variant="outline" size="sm" onClick={() => void loadChain()} disabled={loading}>
                <RefreshCw className={loading ? "size-3.5 animate-spin" : "size-3.5"} />
                Refresh Chain
              </Button>
            </ActionHint>
          </div>
        }
      />

      <ActionClarityBar
        dataLabel="Black-Scholes Analytical · Live NSE CSV Spot"
        dataTone="warning"
        items={[
          { action: "Option Chain", outcome: "Strike-wise theoretical chain anchored to live NSE CSV spot price" },
          { action: "Payoff Lab", outcome: "Simulates multi-leg expiry P&L, breakevens, margin & net Greeks" },
          { action: "Greeks & IV Solver", outcome: "Computes Delta/Gamma/Theta/Vega/Rho or inverts market price to IV" },
        ]}
      />

      {/* Top Controls */}
      <Card className="border-border bg-card">
        <CardContent className="grid grid-cols-1 gap-3 py-3 sm:grid-cols-12">
          <div className="min-w-0 space-y-1 sm:col-span-5">
            <Label htmlFor="opt-underlying" className="text-xs">Underlying</Label>
            <Select value={symbol} onValueChange={setSymbol}>
              <SelectTrigger id="opt-underlying" aria-label="Options underlying" className="h-8 w-full min-w-0 bg-surface-2 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {UNDERLYINGS.map((u) => (
                  <SelectItem key={u.id} value={u.id}>
                    {u.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="min-w-0 space-y-1 sm:col-span-3">
            <Label htmlFor="opt-expiry" className="text-xs">Expiry (Days)</Label>
            <Select value={String(expiryDays)} onValueChange={(v) => setExpiryDays(Number(v))}>
              <SelectTrigger id="opt-expiry" aria-label="Expiry days" className="h-8 w-full min-w-0 bg-surface-2 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[7, 14, 30, 45].map((d) => (
                  <SelectItem key={d} value={String(d)}>
                    {d} Days
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="min-w-0 space-y-1 sm:col-span-4">
            <Label htmlFor="opt-base-iv" className="text-xs">Base Implied Volatility (%)</Label>
            <Input
              id="opt-base-iv"
              type="number"
              min={5}
              max={100}
              step={0.5}
              value={baseIvPct}
              onChange={(e) => setBaseIvPct(e.target.value)}
              className="h-8 bg-surface-2 text-xs num"
            />
          </div>
        </CardContent>
      </Card>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <MetricCard
          label="Underlying Spot"
          value={chain ? chain.spot.toLocaleString("en-IN", { minimumFractionDigits: 2 }) : "—"}
          sublabel={symbol}
          href={`/markets?symbol=${encodeURIComponent(symbol)}`}
          helpText="Current reference price of the stock or index that all option strikes are measured against."
        />
        <MetricCard
          label="ATM Strike"
          value={chain ? chain.atm_strike.toLocaleString("en-IN") : "—"}
          sublabel={`Lot ${chain?.lot_size ?? 75}`}
          helpText="At-The-Money strike: the option strike closest to the current spot price (highest trading activity)."
        />
        <MetricCard
          label="PCR (OI)"
          value={chain ? chain.pcr_oi.toFixed(2) : "—"}
          deltaTone={(chain?.pcr_oi ?? 1) >= 1 ? "positive" : "warning"}
          sublabel="Put / Call OI"
          helpText="Put-Call Ratio of Open Interest. Above 1.0 suggests more put protection/support; below 0.7 leans bearish."
        />
        <MetricCard
          label="Max Pain Strike"
          value={chain ? chain.max_pain_strike.toLocaleString("en-IN") : "—"}
          sublabel="Illustrative OI"
          helpText="The expiry price where option buyers lose the most (and option sellers keep the most premium)."
        />
        <MetricCard
          label="ATM Straddle"
          value={chain?.atm_straddle_price ? `₹${chain.atm_straddle_price.toFixed(1)}` : "—"}
          sublabel={
            chain?.expected_move_pts
              ? `±${chain.expected_move_pts.toFixed(0)} pts (±${chain.expected_move_pct?.toFixed(2)}%)`
              : "0.85 × Straddle"
          }
          icon={TrendingUp}
          helpText="Combined cost of an ATM Call + ATM Put. Estimates how big a move the market expects by expiry."
        />
      </div>

      {/* View Switcher */}
      <div
        role="group"
        aria-label="Options terminal view"
        className="inline-flex min-h-9 flex-wrap items-center gap-1 rounded-lg border border-border bg-surface-2 p-1"
      >
        {(
          [
            { id: "chain", label: "Option Chain" },
            { id: "payoff", label: "Strategy Payoff Lab" },
            { id: "greeks", label: "Greeks & IV Solver" },
          ] as { id: OptionsView; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            aria-pressed={view === tab.id}
            onClick={() => setView(tab.id)}
            className={`inline-flex h-7 shrink-0 items-center rounded-md px-3 text-xs font-medium whitespace-nowrap transition-colors ${
              view === tab.id
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* VIEW 1: OPTION CHAIN */}
      {view === "chain" && (
        <Card className="border-border bg-card">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <Layers className="size-4 text-primary" />
              Analytical Option Chain ({symbol} · {expiryDays}D)
            </CardTitle>
            <CardDescription className="text-xs">
              {chain?.disclaimer ?? "Theoretical Black-Scholes pricing with mild volatility skew."}
            </CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto text-xs">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-border bg-surface-2/60 text-[10px] font-semibold text-subtle uppercase">
                  <th className="px-2 py-2 text-right">CE OI</th>
                  <th className="px-2 py-2 text-right">CE Delta</th>
                  <th className="px-2 py-2 text-right">CE LTP</th>
                  <th className="bg-surface-2 px-3 py-2 text-center text-foreground">Strike (IV%)</th>
                  <th className="px-2 py-2 text-left">PE LTP</th>
                  <th className="px-2 py-2 text-left">PE Delta</th>
                  <th className="px-2 py-2 text-left">PE OI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50 num">
                {(chain?.chain ?? []).map((row) => {
                  const isAtm = chain && Math.abs(row.strike - chain.atm_strike) < 1;
                  const ceItm = chain && row.strike < chain.spot;
                  const peItm = chain && row.strike > chain.spot;
                  return (
                    <tr
                      key={row.strike}
                      className={isAtm ? "bg-primary/10 font-semibold" : "hover:bg-surface-2/40"}
                    >
                      <td className={`px-2 py-2 text-right text-muted-foreground ${ceItm ? "bg-positive/5" : ""}`}>
                        {row.ce.oi.toLocaleString("en-IN")}
                      </td>
                      <td className={`px-2 py-2 text-right text-muted-foreground ${ceItm ? "bg-positive/5" : ""}`}>
                        {row.ce.delta.toFixed(2)}
                      </td>
                      <td className={`px-2 py-2 text-right font-medium text-positive ${ceItm ? "bg-positive/5" : ""}`}>
                        ₹{row.ce.price.toFixed(2)}
                      </td>
                      <td className="bg-surface-2/80 px-3 py-2 text-center">
                        <span className="font-semibold text-foreground">
                          {row.strike.toLocaleString("en-IN")}
                        </span>
                        <span className="ml-1.5 text-[10px] text-subtle">
                          ({row.iv_pct.toFixed(1)}%)
                        </span>
                      </td>
                      <td className={`px-2 py-2 text-left font-medium text-negative ${peItm ? "bg-negative/5" : ""}`}>
                        ₹{row.pe.price.toFixed(2)}
                      </td>
                      <td className={`px-2 py-2 text-left text-muted-foreground ${peItm ? "bg-negative/5" : ""}`}>
                        {row.pe.delta.toFixed(2)}
                      </td>
                      <td className={`px-2 py-2 text-left text-muted-foreground ${peItm ? "bg-negative/5" : ""}`}>
                        {row.pe.oi.toLocaleString("en-IN")}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {/* VIEW 2: STRATEGY PAYOFF LAB */}
      {view === "payoff" && payoff && (
        <div className="space-y-4">
          <div
            role="group"
            aria-label="Options strategy selector"
            className="flex flex-wrap gap-1.5"
          >
            {STRATEGIES.map((s) => (
              <button
                key={s.key}
                type="button"
                aria-pressed={strategyKey === s.key}
                onClick={() => setStrategyKey(s.key)}
                className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                  strategyKey === s.key
                    ? "border-primary/60 bg-primary/15 text-primary"
                    : "border-border bg-card text-muted-foreground hover:text-foreground"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            <Card className="border-border bg-card xl:col-span-8">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold">
                  {payoff.strategy_name} — Expiry Payoff Curve (₹ / Lot)
                </CardTitle>
                <CardDescription className="text-xs">
                  Spot {payoff.spot.toLocaleString("en-IN")} · IV {payoff.iv_pct}% · {payoff.expiry_days}D · Lot {payoff.lot_size}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="h-[280px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={payoff.payoff_curve}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#28364A" />
                      <XAxis dataKey="spot" stroke="#718096" fontSize={11} />
                      <YAxis stroke="#718096" fontSize={11} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#151F30",
                          border: "1px solid #28364A",
                          fontSize: "12px",
                        }}
                      />
                      <ReferenceLine y={0} stroke="#A7B7C9" strokeDasharray="4 4" />
                      <ReferenceLine x={payoff.spot} stroke="#55D6C2" strokeDasharray="2 2" />
                      <Area
                        type="monotone"
                        dataKey="pnl_inr"
                        stroke="#55D6C2"
                        fill="#55D6C2"
                        fillOpacity={0.18}
                        strokeWidth={2}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            <Card className="border-border bg-card xl:col-span-4">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-semibold">Payoff Summary &amp; Net Greeks</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="space-y-1.5 rounded-md border border-border/60 bg-surface-2/40 p-3 num">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Max Profit</span>
                    <span className="font-semibold text-positive">{formatMoney(payoff.max_profit_inr, { decimals: 0 })}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Max Loss</span>
                    <span className="font-semibold text-negative">{formatMoney(payoff.max_loss_inr, { decimals: 0 })}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Est. Margin</span>
                    <span className="font-semibold text-foreground">{formatMoney(payoff.estimated_margin_inr, { decimals: 0 })}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Breakevens</span>
                    <span className="text-foreground">
                      {payoff.breakevens.length > 0 ? payoff.breakevens.map((b) => b.toLocaleString("en-IN")).join(" / ") : "—"}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 num">
                  <div className="rounded border border-border/60 bg-surface-2/40 p-2">
                    <div className="text-[10px] text-subtle uppercase">Delta</div>
                    <div className="font-semibold text-foreground">{payoff.net_greeks.delta.toFixed(3)}</div>
                  </div>
                  <div className="rounded border border-border/60 bg-surface-2/40 p-2">
                    <div className="text-[10px] text-subtle uppercase">Gamma</div>
                    <div className="font-semibold text-foreground">{payoff.net_greeks.gamma.toFixed(5)}</div>
                  </div>
                  <div className="rounded border border-border/60 bg-surface-2/40 p-2">
                    <div className="text-[10px] text-subtle uppercase">Theta / day</div>
                    <div className="font-semibold text-foreground">{payoff.net_greeks.theta_daily.toFixed(2)}</div>
                  </div>
                  <div className="rounded border border-border/60 bg-surface-2/40 p-2">
                    <div className="text-[10px] text-subtle uppercase">Vega / 1%</div>
                    <div className="font-semibold text-foreground">{payoff.net_greeks.vega_1pct.toFixed(2)}</div>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="eyebrow">Legs</div>
                  {payoff.legs.map((lg, idx) => (
                    <div key={idx} className="flex justify-between rounded border border-border/50 px-2 py-1 num">
                      <span className={lg.action === "BUY" ? "text-positive" : "text-negative"}>
                        {lg.action} {lg.instrument_type} {lg.strike}
                      </span>
                      <span className="text-foreground">₹{lg.entry_price.toFixed(2)}</span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* VIEW 3: GREEKS & IV SOLVER */}
      {view === "greeks" && (
        <Card className="border-border bg-card">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <Calculator className="size-4 text-primary" />
              Black-Scholes Greeks &amp; Implied Volatility Solver
            </CardTitle>
            <CardDescription className="text-xs">
              Enter an optional Market Price (₹) to invert implied volatility via bisection.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handleSolveGreeks} className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <div className="space-y-1">
                <Label htmlFor="g-spot" className="text-xs">Spot (₹)</Label>
                <Input id="g-spot" type="number" step="0.05" value={gSpot} onChange={(e) => setGSpot(e.target.value)} className="h-8 bg-surface-2 text-xs num" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="g-strike" className="text-xs">Strike (₹)</Label>
                <Input id="g-strike" type="number" step="1" value={gStrike} onChange={(e) => setGStrike(e.target.value)} className="h-8 bg-surface-2 text-xs num" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="g-days" className="text-xs">Days to Expiry</Label>
                <Input id="g-days" type="number" min={1} max={365} value={gDays} onChange={(e) => setGDays(e.target.value)} className="h-8 bg-surface-2 text-xs num" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="g-iv" className="text-xs">IV (%)</Label>
                <Input id="g-iv" type="number" step="0.1" value={gIv} onChange={(e) => setGIv(e.target.value)} className="h-8 bg-surface-2 text-xs num" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="g-type" className="text-xs">Option Type</Label>
                <Select value={gType} onValueChange={(v) => setGType(v as "CE" | "PE")}>
                  <SelectTrigger id="g-type" aria-label="Option type" className="h-8 bg-surface-2 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="CE">Call (CE)</SelectItem>
                    <SelectItem value="PE">Put (PE)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="g-mkt" className="text-xs">Market Price (opt)</Label>
                <Input id="g-mkt" type="number" step="0.05" placeholder="Invert IV" value={gMktPrice} onChange={(e) => setGMktPrice(e.target.value)} className="h-8 bg-surface-2 text-xs num" />
              </div>
              <div className="sm:col-span-3 lg:col-span-6">
                <Button type="submit" size="sm">
                  Calculate Greeks &amp; IV
                </Button>
              </div>
            </form>

            {greeksRes && (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-8 text-xs num">
                {[
                  { label: "Theoretical Price", val: `₹${greeksRes.price.toFixed(2)}` },
                  { label: "Moneyness", val: greeksRes.moneyness },
                  { label: "Delta", val: greeksRes.delta.toFixed(4) },
                  { label: "Gamma", val: greeksRes.gamma.toFixed(6) },
                  { label: "Theta / day", val: greeksRes.theta_daily.toFixed(3) },
                  { label: "Vega / 1%", val: greeksRes.vega_1pct.toFixed(3) },
                  { label: "Rho / 1%", val: greeksRes.rho_1pct.toFixed(3) },
                  {
                    label: greeksRes.implied_volatility ? "Solved IV" : "Time Value",
                    val: greeksRes.implied_volatility
                      ? `${(greeksRes.implied_volatility * 100).toFixed(2)}%`
                      : `₹${greeksRes.time_value.toFixed(2)}`,
                  },
                ].map((item) => (
                  <div key={item.label} className="rounded-md border border-border/60 bg-surface-2/40 p-2.5">
                    <div className="text-[10px] text-subtle uppercase">{item.label}</div>
                    <div className="mt-0.5 font-semibold text-foreground">{item.val}</div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
