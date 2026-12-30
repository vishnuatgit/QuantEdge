"use client";

import * as React from "react";
import { Activity, AlertCircle, Layers, TrendingDown } from "lucide-react";

import { useQuantEdge } from "@/components/providers/quantedge-store";
import { StatusBadge } from "@/components/shared/status-badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  quantEdgeApi,
  type BackendOrderbookResponse,
  type BackendRangeAnalyticsResponse,
} from "@/lib/api-client";
import { formatCompact, formatPercent, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";

type RangePreset = "1M" | "3M" | "6M" | "1Y" | "ALL";

const QTY_PRESETS = [50, 250, 1000, 2500];
const RANGE_PRESETS: RangePreset[] = ["1M", "3M", "6M", "1Y", "ALL"];

function computeStartDate(preset: RangePreset): string | undefined {
  if (preset === "ALL") return undefined;
  const now = new Date();
  const daysMap: Record<Exclude<RangePreset, "ALL">, number> = {
    "1M": 30,
    "3M": 90,
    "6M": 180,
    "1Y": 365,
  };
  const d = new Date(now.getTime() - daysMap[preset] * 86_400_000);
  return d.toISOString().slice(0, 10);
}

export function OrderbookImpactCard({
  instrumentId,
  symbol,
  providerId = "quantedge_sample",
}: {
  instrumentId: string;
  symbol: string;
  providerId?: string;
}) {
  const { experienceMode } = useQuantEdge();

  const [side, setSide] = React.useState<"BUY" | "SELL">("BUY");
  const [orderQty, setOrderQty] = React.useState<number>(250);
  const [bookData, setBookData] = React.useState<BackendOrderbookResponse | null>(null);
  const [bookLoading, setBookLoading] = React.useState(false);
  const [bookError, setBookError] = React.useState<string | null>(null);

  const [rangePreset, setRangePreset] = React.useState<RangePreset>("1Y");
  const [rangeData, setRangeData] = React.useState<BackendRangeAnalyticsResponse | null>(null);
  const [rangeLoading, setRangeLoading] = React.useState(false);
  const [rangeError, setRangeError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let active = true;
    const safeQty = Math.max(1, Math.min(100_000, Math.floor(Number.isFinite(orderQty) ? orderQty : 1)));
    const timer = window.setTimeout(() => {
      setBookLoading(true);
      setBookError(null);
      quantEdgeApi
        .getOrderbook(instrumentId, { orderQty: safeQty, side, levels: 5, providerId })
        .then((res) => {
          if (active) setBookData(res);
        })
        .catch((err) => {
          if (active) {
            setBookData(null);
            setBookError(err instanceof Error ? err.message : "Could not load simulated order book");
          }
        })
        .finally(() => {
          if (active) setBookLoading(false);
        });
    }, 120);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [instrumentId, side, orderQty, providerId]);

  React.useEffect(() => {
    let active = true;
    const startDate = computeStartDate(rangePreset);
    const timer = window.setTimeout(() => {
      setRangeLoading(true);
      setRangeError(null);
      quantEdgeApi
        .getRangeAnalytics(instrumentId, { startDate, provider: providerId })
        .then((res) => {
          if (active) setRangeData(res);
        })
        .catch((err) => {
          if (active) {
            setRangeData(null);
            setRangeError(err instanceof Error ? err.message : "No range analytics available for window");
          }
        })
        .finally(() => {
          if (active) setRangeLoading(false);
        });
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [instrumentId, rangePreset, providerId]);

  const maxLevelQty = React.useMemo(() => {
    if (!bookData) return 1;
    const all = [...bookData.orderbook.bids, ...bookData.orderbook.asks].map((l) => l.quantity);
    return Math.max(1, ...all);
  }, [bookData]);

  return (
    <div className="grid gap-4 xl:grid-cols-12">
      {/* Left: Simulated Level-5 Order Book & Slippage Preview */}
      <Card className="border-border bg-card xl:col-span-7">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <Layers className="size-4 text-primary" />
                Level-5 Order Book &amp; Market-Impact Simulator — {symbol}
              </CardTitle>
              <CardDescription className="text-xs">
                Dual-heap price-time priority matching with instant VWAP &amp; slippage estimation
              </CardDescription>
            </div>
            <StatusBadge label="SIMULATED DEPTH" tone="warning" dot />
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3 rounded-md border border-border/60 bg-surface-2/40 p-3">
            <div className="space-y-1">
              <div className="text-[11px] font-medium text-muted-foreground">Order Side</div>
              <div className="inline-flex rounded-md border border-border bg-surface p-0.5">
                {(["BUY", "SELL"] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={side === s}
                    onClick={() => setSide(s)}
                    className={cn(
                      "rounded px-3 py-1 text-[11px] font-semibold transition-colors",
                      side === s
                        ? s === "BUY"
                          ? "bg-positive text-background"
                          : "bg-negative text-background"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="ob-order-qty" className="text-[11px] text-muted-foreground">
                Order Quantity
              </Label>
              <div className="flex flex-wrap items-center gap-1.5">
                <Input
                  id="ob-order-qty"
                  type="number"
                  min={1}
                  max={100000}
                  value={orderQty}
                  onChange={(e) => setOrderQty(Number(e.target.value) || 1)}
                  className="h-8 w-24 bg-surface font-mono text-xs num"
                />
                {QTY_PRESETS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    aria-pressed={orderQty === q}
                    onClick={() => setOrderQty(q)}
                    className={cn(
                      "rounded border px-2 py-1 font-mono text-[11px] transition-colors num",
                      orderQty === q
                        ? "border-primary bg-primary/15 font-semibold text-primary"
                        : "border-border bg-surface text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {bookError ? (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-md border border-negative/40 bg-negative/10 px-3 py-2 text-xs text-negative"
            >
              <AlertCircle className="size-3.5 shrink-0" />
              <span>{bookError}</span>
            </div>
          ) : bookLoading && !bookData ? (
            <div className="flex h-44 items-center justify-center rounded border border-border/60 bg-surface-2/30 text-xs text-muted-foreground">
              Loading simulated Level-5 order book...
            </div>
          ) : bookData ? (
            <>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="rounded-md border border-border/60 bg-surface p-2.5">
                  <div className="text-[10px] tracking-wider text-subtle uppercase">Best Bid</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold text-positive num">
                    {bookData.orderbook.best_bid !== null
                      ? formatPrice(bookData.orderbook.best_bid, "INR")
                      : "—"}
                  </div>
                </div>
                <div className="rounded-md border border-border/60 bg-surface p-2.5">
                  <div className="text-[10px] tracking-wider text-subtle uppercase">Best Ask</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold text-negative num">
                    {bookData.orderbook.best_ask !== null
                      ? formatPrice(bookData.orderbook.best_ask, "INR")
                      : "—"}
                  </div>
                </div>
                <div className="rounded-md border border-border/60 bg-surface p-2.5">
                  <div className="text-[10px] tracking-wider text-subtle uppercase">Spread</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold text-foreground num">
                    {bookData.orderbook.spread_bps !== null
                      ? `${bookData.orderbook.spread_bps.toFixed(2)} bps`
                      : "—"}
                  </div>
                </div>
                <div className="rounded-md border border-primary/30 bg-primary/10 p-2.5">
                  <div className="text-[10px] tracking-wider text-primary uppercase">
                    Est. {side} VWAP
                  </div>
                  <div className="mt-0.5 font-mono text-sm font-semibold text-foreground num">
                    {bookData.impact_preview.vwap !== null
                      ? formatPrice(bookData.impact_preview.vwap, "INR")
                      : "—"}
                  </div>
                </div>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                <div className="space-y-1">
                  <div className="flex justify-between px-1 text-[10px] font-semibold tracking-wider text-subtle uppercase">
                    <span>Bid Price</span>
                    <span>Qty (Orders)</span>
                  </div>
                  {bookData.orderbook.bids.map((lvl) => (
                    <div
                      key={`bid-${lvl.price}`}
                      className="relative flex items-center justify-between overflow-hidden rounded border border-border/40 bg-surface px-2 py-1 text-xs"
                    >
                      <div
                        className="pointer-events-none absolute inset-y-0 right-0 bg-positive/15"
                        style={{ width: `${Math.min(100, (lvl.quantity / maxLevelQty) * 100)}%` }}
                      />
                      <span className="relative font-mono font-medium text-positive num">
                        {formatPrice(lvl.price, "INR")}
                      </span>
                      <span className="relative font-mono text-foreground num">
                        {formatCompact(lvl.quantity)}{" "}
                        <span className="text-[10px] text-subtle">({lvl.orders})</span>
                      </span>
                    </div>
                  ))}
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between px-1 text-[10px] font-semibold tracking-wider text-subtle uppercase">
                    <span>Ask Price</span>
                    <span>Qty (Orders)</span>
                  </div>
                  {bookData.orderbook.asks.map((lvl) => (
                    <div
                      key={`ask-${lvl.price}`}
                      className="relative flex items-center justify-between overflow-hidden rounded border border-border/40 bg-surface px-2 py-1 text-xs"
                    >
                      <div
                        className="pointer-events-none absolute inset-y-0 left-0 bg-negative/15"
                        style={{ width: `${Math.min(100, (lvl.quantity / maxLevelQty) * 100)}%` }}
                      />
                      <span className="relative font-mono font-medium text-negative num">
                        {formatPrice(lvl.price, "INR")}
                      </span>
                      <span className="relative font-mono text-foreground num">
                        {formatCompact(lvl.quantity)}{" "}
                        <span className="text-[10px] text-subtle">({lvl.orders})</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/60 bg-surface-2/40 px-3 py-2 text-xs">
                <span className="text-muted-foreground">
                  Market Impact Preview:{" "}
                  <strong className="font-mono text-foreground num">
                    {bookData.impact_preview.filled_qty.toLocaleString("en-IN")} /{" "}
                    {bookData.impact_preview.requested_qty.toLocaleString("en-IN")}
                  </strong>{" "}
                  qty filled across {bookData.impact_preview.fills.length} resting orders
                </span>
                <span
                  className={cn(
                    "font-mono font-semibold num",
                    (bookData.impact_preview.slippage_bps ?? 0) > 10
                      ? "text-warning"
                      : "text-positive",
                  )}
                >
                  Slippage:{" "}
                  {bookData.impact_preview.slippage_bps !== null
                    ? `${bookData.impact_preview.slippage_bps.toFixed(2)} bps`
                    : "0.00 bps"}
                </span>
              </div>
            </>
          ) : null}
        </CardContent>
      </Card>

      {/* Right: O(log n) Segment Tree Range Analytics */}
      <Card className="border-border bg-card xl:col-span-5">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <Activity className="size-4 text-primary" />
                Instant Range Analytics — {symbol}
              </CardTitle>
              <CardDescription className="text-xs">
                O(log n) segment tree + binary search over historical OHLCV bars
              </CardDescription>
            </div>
            <div className="inline-flex rounded-md border border-border bg-surface p-0.5">
              {RANGE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  aria-pressed={rangePreset === preset}
                  onClick={() => setRangePreset(preset)}
                  className={cn(
                    "rounded px-2 py-0.5 text-[11px] font-semibold transition-colors",
                    rangePreset === preset
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {rangeError ? (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-md border border-negative/40 bg-negative/10 px-3 py-2 text-xs text-negative"
            >
              <AlertCircle className="size-3.5 shrink-0" />
              <span>{rangeError}</span>
            </div>
          ) : rangeLoading && !rangeData ? (
            <div className="flex h-44 items-center justify-center rounded border border-border/60 bg-surface-2/30 text-xs text-muted-foreground">
              Querying segment tree range...
            </div>
          ) : rangeData ? (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-md border border-border/60 bg-surface p-3">
                  <div className="text-[10px] tracking-wider text-subtle uppercase">Range High</div>
                  <div className="mt-1 font-mono text-lg font-semibold text-positive num">
                    {formatPrice(rangeData.range_high, "INR")}
                  </div>
                </div>
                <div className="rounded-md border border-border/60 bg-surface p-3">
                  <div className="text-[10px] tracking-wider text-subtle uppercase">Range Low</div>
                  <div className="mt-1 font-mono text-lg font-semibold text-negative num">
                    {formatPrice(rangeData.range_low, "INR")}
                  </div>
                </div>
                <div className="rounded-md border border-border/60 bg-surface p-3">
                  <div className="flex items-center gap-1 text-[10px] tracking-wider text-subtle uppercase">
                    <TrendingDown className="size-3 text-negative" />
                    Max Drawdown
                  </div>
                  <div className="mt-1 font-mono text-lg font-semibold text-negative num">
                    {rangeData.max_drawdown_pct.toFixed(2)}%
                  </div>
                </div>
                <div className="rounded-md border border-border/60 bg-surface p-3">
                  <div className="text-[10px] tracking-wider text-subtle uppercase">
                    Window Return
                  </div>
                  <div
                    className={cn(
                      "mt-1 font-mono text-lg font-semibold num",
                      rangeData.window_open_close.return_pct >= 0
                        ? "text-positive"
                        : "text-negative",
                    )}
                  >
                    {formatPercent(rangeData.window_open_close.return_pct)}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5 rounded-md border border-border/60 bg-surface-2/40 p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-subtle">Window</span>
                  <span className="font-mono text-[11px] text-foreground tabular-nums">
                    {rangeData.start_date} → {rangeData.end_date}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-subtle">Trading Bars Matched</span>
                  <span className="font-mono text-[11px] text-foreground num">
                    {rangeData.bars.toLocaleString("en-IN")} of{" "}
                    {rangeData.total_bars_indexed.toLocaleString("en-IN")}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-subtle">Start → End Close</span>
                  <span className="font-mono text-[11px] text-foreground num">
                    {formatPrice(rangeData.window_open_close.start_close, "INR")} →{" "}
                    {formatPrice(rangeData.window_open_close.end_close, "INR")}
                  </span>
                </div>
              </div>
            </>
          ) : null}

          {experienceMode === "visual" && (
            <p className="rounded-md border border-primary/25 bg-primary/5 p-3 text-[11px] leading-relaxed text-muted-foreground">
              <strong className="text-foreground">Plain-English Decoder:</strong>{" "}
              <strong>Spread (bps)</strong> is the gap between the best buyer and seller (100 bps =
              1%). <strong>Slippage</strong> shows how much worse your average fill gets on larger
              orders. <strong>Max Drawdown</strong> is the worst peak-to-trough drop during the
              selected window.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
