"use client";

import * as React from "react";
import Link from "next/link";
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  RefreshCw,
  Search,
  Star,
  TrendingDown,
  TrendingUp,
  Upload,
} from "lucide-react";
import { toast } from "sonner";

import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { quantEdgeApi, type NseMarketPulseResponse } from "@/lib/api-client";
import { formatCompact, formatPercent, formatPrice } from "@/lib/format";

type PulseView = "nifty50" | "preopen" | "gainers" | "losers" | "52w_high" | "52w_low";

export function NseMarketPulsePanel({
  onSelectSymbol,
}: {
  onSelectSymbol?: (instId: string) => void;
} = {}) {
  const [pulse, setPulse] = React.useState<NseMarketPulseResponse | null>(null);
  const [view, setView] = React.useState<PulseView>("nifty50");
  const [query, setQuery] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [refreshing, setRefreshing] = React.useState(false);

  const loadPulse = React.useCallback(async (showToast = false) => {
    setRefreshing(true);
    try {
      const res = await quantEdgeApi.getNseMarketPulse();
      setPulse(res);
      setError(null);
      if (showToast) toast.success(`Refreshed NSE Market Pulse (${res.as_of})`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load NSE Market Pulse");
      if (showToast) toast.error("Failed to refresh NSE Market Pulse");
    } finally {
      setRefreshing(false);
    }
  }, []);

  const renderSymbolCell = (symbol: string) => {
    const instId = `NSE:${symbol}`;
    if (onSelectSymbol) {
      return (
        <button
          type="button"
          onClick={() => onSelectSymbol(instId)}
          className="cursor-pointer font-semibold text-foreground transition-colors hover:text-primary hover:underline"
        >
          {symbol}
        </button>
      );
    }
    return (
      <Link
        href={`/markets?symbol=${encodeURIComponent(instId)}`}
        className="font-semibold text-foreground transition-colors hover:text-primary hover:underline"
      >
        {symbol}
      </Link>
    );
  };

  const renderRowActions = (symbol: string) => {
    const instId = `NSE:${symbol}`;
    return (
      <div className="inline-flex items-center justify-end gap-1">
        <Button variant="ghost" size="xs" className="h-6 px-1.5 text-[10px] text-primary" asChild>
          <Link href={`/execution?symbol=${encodeURIComponent(instId)}`}>Trade</Link>
        </Button>
        <Button
          variant="ghost"
          size="icon-xs"
          aria-label={`Add ${instId} to watchlist`}
          onClick={() => void handleWatchSymbol(symbol)}
        >
          <Star className="size-3.5 text-subtle transition-colors hover:text-primary" />
        </Button>
      </div>
    );
  };

  React.useEffect(() => {
    let active = true;
    quantEdgeApi
      .getNseMarketPulse()
      .then((res) => {
        if (!active) return;
        setPulse(res);
        setError(null);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Failed to load NSE Market Pulse");
      });
    return () => {
      active = false;
    };
  }, []);

  const handleWatchSymbol = React.useCallback(async (symbol: string) => {
    const instId = `NSE:${symbol}`;
    try {
      const wlRes = await quantEdgeApi.listWatchlists();
      const target = wlRes.watchlists[0];
      if (!target) {
        toast.error("Create a watchlist first in /watchlists");
        return;
      }
      await quantEdgeApi.addWatchlistSymbol(target.id, instId);
      toast.success(`Added ${instId} to "${target.name}"`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : `Could not add ${instId}`);
    }
  }, []);

  const q = query.trim().toLowerCase();

  const filteredGainers = React.useMemo(
    () => (pulse?.top_gainers ?? []).filter((r) => !q || r.symbol.toLowerCase().includes(q)),
    [pulse, q],
  );
  const filteredLosers = React.useMemo(
    () => (pulse?.top_losers ?? []).filter((r) => !q || r.symbol.toLowerCase().includes(q)),
    [pulse, q],
  );
  const filteredHighs = React.useMemo(
    () =>
      (pulse?.week52_highs ?? []).filter(
        (r) => !q || r.symbol.toLowerCase().includes(q) || r.series.toLowerCase().includes(q),
      ),
    [pulse, q],
  );
  const filteredLows = React.useMemo(
    () =>
      (pulse?.week52_lows ?? []).filter(
        (r) => !q || r.symbol.toLowerCase().includes(q) || r.series.toLowerCase().includes(q),
      ),
    [pulse, q],
  );
  const filteredNifty50 = React.useMemo(
    () => (pulse?.nifty50_constituents ?? []).filter((r) => !q || r.symbol.toLowerCase().includes(q)),
    [pulse, q],
  );
  const filteredPreopen = React.useMemo(
    () => (pulse?.preopen_market ?? []).filter((r) => !q || r.symbol.toLowerCase().includes(q)),
    [pulse, q],
  );

  if (error) {
    return (
      <Card id="nse-pulse" className="border-border bg-card">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">NSE Market Pulse (CSV Snapshot)</CardTitle>
          <CardDescription className="text-xs text-warning">{error}</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (!pulse) {
    return (
      <Card id="nse-pulse" className="border-border bg-card">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">NSE Market Pulse</CardTitle>
          <CardDescription className="text-xs">Loading NSE CSV snapshots...</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const { summary } = pulse;
  const lowSharePct = Number((100 - summary.high_share_pct).toFixed(1));

  return (
    <Card id="nse-pulse" className="border-border bg-card">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base font-semibold">
              <Activity className="size-4 text-primary" />
              NSE Market Pulse &amp; 52-Week Breadth
            </CardTitle>
            <CardDescription className="text-xs">
              {pulse.source} · Snapshot as of {pulse.as_of}
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge
              label={`${pulse.exchange} · ${pulse.data_classification} · ${pulse.as_of}`}
              tone="info"
              dot
            />
            <Button
              variant="outline"
              size="xs"
              aria-label="Refresh NSE Market Pulse"
              disabled={refreshing}
              onClick={() => void loadPulse(true)}
            >
              <RefreshCw className={refreshing ? "size-3.5 animate-spin" : "size-3.5"} />
              Refresh
            </Button>
            <Button variant="outline" size="xs" asChild>
              <Link href="/data-sources#nse-pulse-upload">
                <Upload className="size-3.5" />
                Upload CSV
              </Link>
            </Button>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Official NIFTY 50 Snapshot Strip */}
        {pulse.nifty50_index && (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-primary/30 bg-primary/5 px-4 py-3 text-xs">
            <div className="flex flex-wrap items-baseline gap-3">
              <div>
                <div className="text-[10px] font-semibold tracking-wider text-primary uppercase">
                  NIFTY 50 · Official CSV Snapshot
                </div>
                <div className="mt-0.5 flex items-baseline gap-2 num">
                  <span className="text-xl font-bold text-foreground">
                    {pulse.nifty50_index.ltp.toLocaleString("en-IN", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </span>
                  <span
                    className={`text-xs font-semibold ${
                      pulse.nifty50_index.change >= 0 ? "text-positive" : "text-negative"
                    }`}
                  >
                    {pulse.nifty50_index.change >= 0 ? "+" : ""}
                    {pulse.nifty50_index.change.toFixed(2)} (
                    {formatPercent(pulse.nifty50_index.change_pct / 100)})
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-[11px] sm:grid-cols-4 num">
              <div>
                <span className="text-subtle">O / H / L</span>
                <div className="font-medium text-foreground">
                  {pulse.nifty50_index.open.toLocaleString("en-IN")} /{" "}
                  {pulse.nifty50_index.high.toLocaleString("en-IN")} /{" "}
                  {pulse.nifty50_index.low.toLocaleString("en-IN")}
                </div>
              </div>
              <div>
                <span className="text-subtle">Indicative VWAP</span>
                <div className="font-medium text-foreground">
                  {pulse.nifty50_index.indicative_vwap
                    ? pulse.nifty50_index.indicative_vwap.toLocaleString("en-IN", {
                        minimumFractionDigits: 2,
                      })
                    : "—"}
                </div>
              </div>
              <div>
                <span className="text-subtle">52W Range</span>
                <div className="font-medium text-foreground">
                  {pulse.nifty50_index.week52_low.toLocaleString("en-IN")} –{" "}
                  {pulse.nifty50_index.week52_high.toLocaleString("en-IN")}
                </div>
              </div>
              <div>
                <span className="text-subtle">Turnover / Breadth</span>
                <div className="font-medium text-foreground">
                  ₹{pulse.nifty50_index.value_cr.toLocaleString("en-IN")} Cr ·{" "}
                  <span className="text-positive">{summary.nifty50_advances ?? 0}A</span> /{" "}
                  <span className="text-negative">{summary.nifty50_declines ?? 0}D</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Breadth & Key Stats */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-lg border border-border/70 bg-surface-2/50 p-3">
            <div className="text-[11px] text-subtle uppercase">52W High / Low Ratio</div>
            <div className="mt-1 text-lg font-semibold text-foreground num">
              {summary.high_low_ratio.toFixed(2)}×
            </div>
            <div className="text-[11px] text-muted-foreground num">
              {summary.high_52w_count} highs vs {summary.low_52w_count} lows
            </div>
          </div>

          <div className="rounded-lg border border-border/70 bg-surface-2/50 p-3">
            <div className="text-[11px] text-subtle uppercase">Top Gainer</div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-sm font-semibold text-foreground">
                {summary.top_gainer?.symbol ?? "—"}
              </span>
              <span className="text-xs font-semibold text-positive num">
                {summary.top_gainer ? formatPercent(summary.top_gainer.change_pct / 100) : "—"}
              </span>
            </div>
            <div className="text-[11px] text-muted-foreground num">
              {summary.top_gainer ? formatPrice(summary.top_gainer.ltp, "INR") : "—"} · ₹
              {summary.gainers_turnover_cr.toFixed(0)} Cr total
            </div>
          </div>

          <div className="rounded-lg border border-border/70 bg-surface-2/50 p-3">
            <div className="text-[11px] text-subtle uppercase">Top Loser</div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="text-sm font-semibold text-foreground">
                {summary.top_loser?.symbol ?? "—"}
              </span>
              <span className="text-xs font-semibold text-negative num">
                {summary.top_loser ? formatPercent(summary.top_loser.change_pct / 100) : "—"}
              </span>
            </div>
            <div className="text-[11px] text-muted-foreground num">
              {summary.top_loser ? formatPrice(summary.top_loser.ltp, "INR") : "—"} · ₹
              {summary.losers_turnover_cr.toFixed(0)} Cr total
            </div>
          </div>

          <div className="rounded-lg border border-border/70 bg-surface-2/50 p-3">
            <div className="text-[11px] text-subtle uppercase">52W Breadth Split</div>
            <div className="mt-2 flex h-2.5 w-full overflow-hidden rounded-full bg-surface">
              <div
                className="bg-positive"
                style={{ width: `${summary.high_share_pct}%` }}
                aria-label={`${summary.high_share_pct}% 52-week highs`}
              />
              <div
                className="bg-negative"
                style={{ width: `${lowSharePct}%` }}
                aria-label={`${lowSharePct}% 52-week lows`}
              />
            </div>
            <div className="mt-1.5 flex justify-between text-[11px] num">
              <span className="text-positive">{summary.high_share_pct}% Highs</span>
              <span className="text-negative">{lowSharePct}% Lows</span>
            </div>
          </div>
        </div>

        {/* View Switcher + Search */}
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div
            role="group"
            aria-label="Select NSE Market Pulse view"
            className="inline-flex min-h-9 flex-wrap items-center gap-1 rounded-lg bg-surface-2 p-1"
          >
            {(
              [
                { id: "nifty50", label: `NIFTY 50 (${pulse.nifty50_constituents?.length ?? 0})` },
                { id: "preopen", label: `Pre-Open Book (${pulse.preopen_market?.length ?? 0})` },
                { id: "gainers", label: `Top Gainers (${pulse.top_gainers.length})` },
                { id: "losers", label: `Top Losers (${pulse.top_losers.length})` },
                { id: "52w_high", label: `52W Highs (${pulse.week52_highs.length})` },
                { id: "52w_low", label: `52W Lows (${pulse.week52_lows.length})` },
              ] as { id: PulseView; label: string }[]
            ).map((opt) => {
              const active = view === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setView(opt.id)}
                  className={`inline-flex h-7 shrink-0 items-center rounded-md px-2 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    active
                      ? "bg-surface text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-52">
            <Search className="pointer-events-none absolute top-2 left-2.5 size-3.5 text-subtle" />
            <Input
              aria-label="Filter NSE Market Pulse symbols"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search symbol or series..."
              className="h-8 bg-surface-2 pl-8 text-xs"
            />
          </div>
        </div>

        {/* Tables */}
        <div className="max-h-[420px] overflow-auto rounded-lg border border-border">
          {view === "nifty50" ? (
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-surface-2 text-[11px] font-semibold text-subtle uppercase">
                <tr>
                  <th className="px-3 py-2">Symbol</th>
                  <th className="px-3 py-2 text-right">Open</th>
                  <th className="px-3 py-2 text-right">High</th>
                  <th className="px-3 py-2 text-right">Low</th>
                  <th className="px-3 py-2 text-right">LTP (₹)</th>
                  <th className="px-3 py-2 text-right">% Chg</th>
                  <th className="px-3 py-2 text-right">Volume</th>
                  <th className="px-3 py-2 text-right">Value (Cr)</th>
                  <th className="hidden px-3 py-2 text-right lg:table-cell">52W L / H</th>
                  <th className="hidden px-3 py-2 text-right md:table-cell">30D %</th>
                  <th className="hidden px-3 py-2 text-right md:table-cell">365D %</th>
                  <th className="px-3 py-2 text-right">Watch</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {filteredNifty50.map((row) => (
                  <tr key={row.symbol} className="transition-colors duration-150 hover:bg-surface-2/70">
                    <td className="px-3 py-2">{renderSymbolCell(row.symbol)}</td>
                    <td className="px-3 py-2 text-right num text-muted-foreground">
                      {formatPrice(row.open, "INR")}
                    </td>
                    <td className="px-3 py-2 text-right num text-muted-foreground">
                      {formatPrice(row.high, "INR")}
                    </td>
                    <td className="px-3 py-2 text-right num text-muted-foreground">
                      {formatPrice(row.low, "INR")}
                    </td>
                    <td className="px-3 py-2 text-right font-medium num text-foreground">
                      {formatPrice(row.ltp, "INR")}
                    </td>
                    <td
                      className={`px-3 py-2 text-right font-semibold num ${
                        row.change_pct >= 0 ? "text-positive" : "text-negative"
                      }`}
                    >
                      {formatPercent(row.change_pct / 100)}
                    </td>
                    <td className="px-3 py-2 text-right num text-muted-foreground">
                      {formatCompact(row.volume)}
                    </td>
                    <td className="px-3 py-2 text-right num text-foreground">
                      ₹{row.value_cr.toFixed(2)}
                    </td>
                    <td className="hidden px-2.5 py-2 text-right num text-subtle xl:table-cell">
                      {row.week52_low.toLocaleString("en-IN")} /{" "}
                      {row.week52_high.toLocaleString("en-IN")}
                    </td>
                    <td
                      className={`hidden px-3 py-2 text-right num md:table-cell ${
                        row.chng_30d_pct >= 0 ? "text-positive" : "text-negative"
                      }`}
                    >
                      {formatPercent(row.chng_30d_pct / 100)}
                    </td>
                    <td
                      className={`hidden px-3 py-2 text-right num md:table-cell ${
                        row.chng_365d_pct >= 0 ? "text-positive" : "text-negative"
                      }`}
                    >
                      {formatPercent(row.chng_365d_pct / 100)}
                    </td>
                    <td className="px-3 py-2 text-right">{renderRowActions(row.symbol)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : view === "preopen" ? (
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-surface-2 text-[11px] font-semibold text-subtle uppercase">
                <tr>
                  <th className="px-3 py-2">Symbol</th>
                  <th className="px-3 py-2 text-right">Prev Close</th>
                  <th className="px-3 py-2 text-right">Best Bid (Qty @ ₹)</th>
                  <th className="px-3 py-2 text-right">Best Ask (₹ @ Qty)</th>
                  <th className="px-3 py-2 text-right">Final Open (₹)</th>
                  <th className="px-3 py-2 text-right">% Chg</th>
                  <th className="px-3 py-2 text-right">Final Vol</th>
                  <th className="px-3 py-2 text-right">Value (Cr)</th>
                  <th className="hidden px-2.5 py-2 text-right xl:table-cell">FFM Cap (Cr)</th>
                  <th className="px-3 py-2 text-right">Watch</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {filteredPreopen.map((row) => (
                  <tr key={row.symbol} className="transition-colors duration-150 hover:bg-surface-2/70">
                    <td className="px-3 py-2">{renderSymbolCell(row.symbol)}</td>
                    <td className="px-3 py-2 text-right num text-muted-foreground">
                      {formatPrice(row.prev_close, "INR")}
                    </td>
                    <td className="px-3 py-2 text-right num text-positive">
                      {row.best_bid_qty.toLocaleString("en-IN")} @ {row.best_bid_price.toFixed(2)}
                    </td>
                    <td className="px-3 py-2 text-right num text-negative">
                      {row.best_ask_price.toFixed(2)} @ {row.best_ask_qty.toLocaleString("en-IN")}
                    </td>
                    <td className="px-3 py-2 text-right font-medium num text-foreground">
                      {formatPrice(row.final_price, "INR")}
                    </td>
                    <td
                      className={`px-3 py-2 text-right font-semibold num ${
                        row.change_pct >= 0 ? "text-positive" : "text-negative"
                      }`}
                    >
                      {formatPercent(row.change_pct / 100)}
                    </td>
                    <td className="px-3 py-2 text-right num text-muted-foreground">
                      {formatCompact(row.final_volume)}
                    </td>
                    <td className="px-3 py-2 text-right num text-foreground">
                      ₹{row.value_cr.toFixed(2)}
                    </td>
                    <td className="hidden px-2.5 py-2 text-right num text-subtle xl:table-cell">
                      ₹{Math.round(row.ffm_cap_cr).toLocaleString("en-IN")}
                    </td>
                    <td className="px-3 py-2 text-right">{renderRowActions(row.symbol)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : view === "gainers" || view === "losers" ? (
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-surface-2 text-[11px] font-semibold text-subtle uppercase">
                <tr>
                  <th className="px-3 py-2">Symbol</th>
                  <th className="px-3 py-2 text-right">Open</th>
                  <th className="px-3 py-2 text-right">High</th>
                  <th className="px-3 py-2 text-right">Low</th>
                  <th className="px-3 py-2 text-right">LTP (₹)</th>
                  <th className="px-3 py-2 text-right">% Chg</th>
                  <th className="px-3 py-2 text-right">Volume</th>
                  <th className="px-3 py-2 text-right">Value (Cr)</th>
                  <th className="hidden px-3 py-2 text-right md:table-cell">CA Date</th>
                  <th className="px-3 py-2 text-right">Watch</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {(view === "gainers" ? filteredGainers : filteredLosers).map((row) => (
                  <tr key={row.symbol} className="transition-colors duration-150 hover:bg-surface-2/70">
                    <td className="px-3 py-2">{renderSymbolCell(row.symbol)}</td>
                    <td className="px-3 py-2 text-right num text-muted-foreground">
                      {formatPrice(row.open, "INR")}
                    </td>
                    <td className="px-3 py-2 text-right num text-muted-foreground">
                      {formatPrice(row.high, "INR")}
                    </td>
                    <td className="px-3 py-2 text-right num text-muted-foreground">
                      {formatPrice(row.low, "INR")}
                    </td>
                    <td className="px-3 py-2 text-right font-medium num text-foreground">
                      {formatPrice(row.ltp, "INR")}
                    </td>
                    <td
                      className={`px-3 py-2 text-right font-semibold num ${
                        row.change_pct >= 0 ? "text-positive" : "text-negative"
                      }`}
                    >
                      {formatPercent(row.change_pct / 100)}
                    </td>
                    <td className="px-3 py-2 text-right num text-muted-foreground">
                      {formatCompact(row.volume)}
                    </td>
                    <td className="px-3 py-2 text-right num text-foreground">
                      ₹{row.value_cr.toFixed(2)}
                    </td>
                    <td className="hidden px-3 py-2 text-right text-subtle md:table-cell">
                      {row.corporate_action_date || "—"}
                    </td>
                    <td className="px-3 py-2 text-right">{renderRowActions(row.symbol)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-surface-2 text-[11px] font-semibold text-subtle uppercase">
                <tr>
                  <th className="px-3 py-2">Symbol</th>
                  <th className="px-3 py-2">Series</th>
                  <th className="px-3 py-2 text-right">LTP (₹)</th>
                  <th className="px-3 py-2 text-right">% Chg</th>
                  <th className="px-3 py-2 text-right">
                    {view === "52w_high" ? "New 52W High" : "New 52W Low"}
                  </th>
                  <th className="px-3 py-2 text-right">
                    {view === "52w_high" ? "Prev. High" : "Prev. Low"}
                  </th>
                  <th className="hidden px-3 py-2 text-right sm:table-cell">Prev. Date</th>
                  <th className="px-3 py-2 text-right">Watch</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {(view === "52w_high" ? filteredHighs : filteredLows).map((row) => (
                  <tr key={`${row.symbol}-${row.series}`} className="transition-colors duration-150 hover:bg-surface-2/70">
                    <td className="px-3 py-2">{renderSymbolCell(row.symbol)}</td>
                    <td className="px-3 py-2">
                      <span className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                        {row.series}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right font-medium num text-foreground">
                      {formatPrice(row.ltp, "INR")}
                    </td>
                    <td
                      className={`px-3 py-2 text-right font-semibold num ${
                        row.change_pct >= 0 ? "text-positive" : "text-negative"
                      }`}
                    >
                      {formatPercent(row.change_pct / 100)}
                    </td>
                    <td className="px-3 py-2 text-right num text-foreground">
                      {formatPrice(row.new_52w_price, "INR")}
                    </td>
                    <td className="px-3 py-2 text-right num text-muted-foreground">
                      {row.prev_extreme_price > 0 ? formatPrice(row.prev_extreme_price, "INR") : "—"}
                    </td>
                    <td className="hidden px-3 py-2 text-right text-subtle sm:table-cell">
                      {row.prev_extreme_date || "—"}
                    </td>
                    <td className="px-3 py-2 text-right">{renderRowActions(row.symbol)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

export function NseMarketPulseSummaryCard() {
  const [pulse, setPulse] = React.useState<NseMarketPulseResponse | null>(null);

  React.useEffect(() => {
    let active = true;
    quantEdgeApi
      .getNseMarketPulse()
      .then((res) => {
        if (active) setPulse(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  if (!pulse) return null;
  const { summary } = pulse;
  const lowSharePct = Number((100 - summary.high_share_pct).toFixed(1));

  return (
    <Card className="qe-panel">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
        <div>
          <CardTitle className="flex items-center gap-2 text-sm font-semibold">
            <Activity className="size-4 text-primary" />
            NSE Market Pulse &amp; 52W Breadth
          </CardTitle>
          <CardDescription className="text-xs">
            Real NSE India CSV snapshot · {pulse.as_of}
          </CardDescription>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge label={`NSE · CSV_IMPORTED`} tone="info" dot />
          <Button variant="outline" size="xs" asChild>
            <Link href="/markets#nse-pulse">
              Explore All
              <ArrowUpRight className="size-3.5" />
            </Link>
          </Button>
        </div>
      </CardHeader>
      <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {pulse.nifty50_index && (
          <Link
            href="/markets?symbol=NSE%3ANIFTY50"
            className="qe-interactive group block space-y-1.5 rounded-lg border border-primary/30 bg-primary/5 p-3 text-xs"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-primary uppercase">NIFTY 50 Index</span>
              <span className="inline-flex items-center gap-0.5 font-mono text-[10px] text-subtle transition-colors group-hover:text-primary">
                MW-NIFTY-50
                <ArrowUpRight className="size-3" />
              </span>
            </div>
            <div className="flex items-baseline gap-2 num">
              <span className="text-base font-bold text-foreground">
                {pulse.nifty50_index.ltp.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
              </span>
              <span
                className={`text-xs font-semibold ${
                  pulse.nifty50_index.change_pct >= 0 ? "text-positive" : "text-negative"
                }`}
              >
                {formatPercent(pulse.nifty50_index.change_pct / 100)}
              </span>
            </div>
            <div className="flex justify-between text-[11px] text-muted-foreground num">
              <span>
                <strong className="text-positive">{summary.nifty50_advances ?? 0}</strong> Adv ·{" "}
                <strong className="text-negative">{summary.nifty50_declines ?? 0}</strong> Dec
              </span>
              <span>₹{pulse.nifty50_index.value_cr.toLocaleString("en-IN")} Cr</span>
            </div>
          </Link>
        )}

        <div className="space-y-2 rounded-lg border border-border/60 bg-surface-2/40 p-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-foreground">52-Week Extremes</span>
            <span className="font-mono text-[11px] text-muted-foreground num">
              Ratio {summary.high_low_ratio.toFixed(2)}×
            </span>
          </div>
          <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-surface">
            <div className="bg-positive" style={{ width: `${summary.high_share_pct}%` }} />
            <div className="bg-negative" style={{ width: `${lowSharePct}%` }} />
          </div>
          <div className="flex justify-between text-[11px] num">
            <span className="inline-flex items-center gap-1 text-positive">
              <TrendingUp className="size-3" />
              {summary.high_52w_count} Highs ({summary.high_share_pct}%)
            </span>
            <span className="inline-flex items-center gap-1 text-negative">
              <TrendingDown className="size-3" />
              {summary.low_52w_count} Lows ({lowSharePct}%)
            </span>
          </div>
        </div>

        <div className="space-y-1.5 rounded-lg border border-border/60 bg-surface-2/40 p-3 text-xs">
          <div className="flex items-center gap-1 text-[11px] font-semibold text-positive uppercase">
            <ArrowUpRight className="size-3.5" />
            Top 3 Gainers
          </div>
          {pulse.top_gainers.slice(0, 3).map((g) => (
            <Link
              key={g.symbol}
              href={`/markets?symbol=${encodeURIComponent(`NSE:${g.symbol}`)}`}
              className="-mx-1.5 flex items-center justify-between rounded px-1.5 py-0.5 transition-colors duration-150 hover:bg-surface-2/80"
            >
              <span className="font-medium text-foreground">{g.symbol}</span>
              <span className="num text-positive">
                {formatPrice(g.ltp, "INR")} ({formatPercent(g.change_pct / 100)})
              </span>
            </Link>
          ))}
        </div>

        <div className="space-y-1.5 rounded-lg border border-border/60 bg-surface-2/40 p-3 text-xs">
          <div className="flex items-center gap-1 text-[11px] font-semibold text-negative uppercase">
            <ArrowDownRight className="size-3.5" />
            Top 3 Losers
          </div>
          {pulse.top_losers.slice(0, 3).map((l) => (
            <Link
              key={l.symbol}
              href={`/markets?symbol=${encodeURIComponent(`NSE:${l.symbol}`)}`}
              className="-mx-1.5 flex items-center justify-between rounded px-1.5 py-0.5 transition-colors duration-150 hover:bg-surface-2/80"
            >
              <span className="font-medium text-foreground">{l.symbol}</span>
              <span className="num text-negative">
                {formatPrice(l.ltp, "INR")} ({formatPercent(l.change_pct / 100)})
              </span>
            </Link>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
