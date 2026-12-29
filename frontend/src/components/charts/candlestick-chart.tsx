"use client";

import * as React from "react";

import { formatCompact, formatDate, formatPercent, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";

export interface OhlcvBarPoint {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

interface CandlestickChartProps {
  bars: OhlcvBarPoint[];
  symbol: string;
  height?: number;
  className?: string;
}

type WindowKey = "30D" | "60D" | "120D" | "ALL";

function computeSma(values: number[], period: number): (number | null)[] {
  const out: (number | null)[] = new Array(values.length).fill(null);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}

function computeEma(values: number[], period: number): (number | null)[] {
  const out: (number | null)[] = new Array(values.length).fill(null);
  if (values.length < period) return out;
  const k = 2 / (period + 1);
  let ema = 0;
  for (let i = 0; i < period; i++) ema += values[i];
  ema /= period;
  out[period - 1] = ema;
  for (let i = period; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
    out[i] = ema;
  }
  return out;
}

export function CandlestickChart({
  bars,
  symbol,
  height = 310,
  className,
}: CandlestickChartProps) {
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = React.useState(640);
  const [windowKey, setWindowKey] = React.useState<WindowKey>("60D");
  const [viewMode, setViewMode] = React.useState<"candles" | "area">("candles");
  const [showSma20, setShowSma20] = React.useState(true);
  const [showEma50, setShowEma50] = React.useState(true);
  const [showVolume, setShowVolume] = React.useState(true);
  const [hoverIdx, setHoverIdx] = React.useState<number | null>(null);
  const areaGradId = React.useId();

  React.useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const next = Math.max(300, Math.round(el.clientWidth));
      setWidth(next);
    };
    update();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Compute indicators on the full series before slicing so warm-up stays accurate.
  const enriched = React.useMemo(() => {
    const closes = bars.map((b) => b.close);
    const sma20 = computeSma(closes, 20);
    const ema50 = computeEma(closes, 50);
    return bars.map((bar, idx) => ({
      ...bar,
      sma20: sma20[idx],
      ema50: ema50[idx],
    }));
  }, [bars]);

  const visible = React.useMemo(() => {
    if (windowKey === "30D") return enriched.slice(-30);
    if (windowKey === "60D") return enriched.slice(-60);
    if (windowKey === "120D") return enriched.slice(-120);
    return enriched;
  }, [enriched, windowKey]);

  if (bars.length === 0) {
    return (
      <div
        className={cn(
          "flex w-full items-center justify-center rounded-md border border-dashed border-border bg-surface-2/30 text-xs text-muted-foreground",
          className,
        )}
        style={{ height }}
      >
        No OHLCV bars available for {symbol}.
      </div>
    );
  }

  const activeIndex = hoverIdx !== null && hoverIdx < visible.length ? hoverIdx : visible.length - 1;
  const activeBar = visible[activeIndex];
  const barChangePct = activeBar.open > 0 ? activeBar.close / activeBar.open - 1 : 0;

  // Layout geometry
  const padLeft = 8;
  const padRight = 66;
  const padTop = 10;
  const padBottom = 22;
  const plotW = Math.max(120, width - padLeft - padRight);
  const innerH = Math.max(160, height - padTop - padBottom);
  const volRatio = showVolume ? 0.22 : 0;
  const gapH = showVolume ? 10 : 0;
  const volH = Math.round(innerH * volRatio);
  const priceH = innerH - volH - gapH;
  const volTop = padTop + priceH + gapH;

  let minPrice = Infinity;
  let maxPrice = -Infinity;
  let maxVol = 0;
  for (const b of visible) {
    if (b.low < minPrice) minPrice = b.low;
    if (b.high > maxPrice) maxPrice = b.high;
    if (showSma20 && b.sma20 !== null) {
      if (b.sma20 < minPrice) minPrice = b.sma20;
      if (b.sma20 > maxPrice) maxPrice = b.sma20;
    }
    if (showEma50 && b.ema50 !== null) {
      if (b.ema50 < minPrice) minPrice = b.ema50;
      if (b.ema50 > maxPrice) maxPrice = b.ema50;
    }
    if (b.volume > maxVol) maxVol = b.volume;
  }
  const rawSpan = Math.max(maxPrice - minPrice, 0.01);
  const paddedMin = minPrice - rawSpan * 0.06;
  const paddedMax = maxPrice + rawSpan * 0.06;
  const priceSpan = Math.max(paddedMax - paddedMin, 0.01);
  const safeMaxVol = Math.max(maxVol, 1);

  const stepX = plotW / Math.max(visible.length, 1);
  const bodyW = Math.max(1.5, Math.min(10, stepX * 0.64));
  const xAt = (i: number) => padLeft + (i + 0.5) * stepX;
  const yAt = (p: number) => padTop + ((paddedMax - p) / priceSpan) * priceH;

  const gridLevels = [0, 0.25, 0.5, 0.75, 1].map((t) => ({
    y: padTop + t * priceH,
    val: paddedMax - t * priceSpan,
  }));

  const buildPolyline = (getter: (b: (typeof visible)[number]) => number | null) => {
    const pts: string[] = [];
    visible.forEach((b, i) => {
      const v = getter(b);
      if (v !== null) pts.push(`${xAt(i).toFixed(1)},${yAt(v).toFixed(1)}`);
    });
    return pts.join(" ");
  };

  const areaPath = (() => {
    const linePts = visible.map((b, i) => `${i === 0 ? "M" : "L"}${xAt(i).toFixed(1)},${yAt(b.close).toFixed(1)}`);
    const lastX = xAt(visible.length - 1).toFixed(1);
    const firstX = xAt(0).toFixed(1);
    const baseY = (padTop + priceH).toFixed(1);
    return `${linePts.join(" ")} L${lastX},${baseY} L${firstX},${baseY} Z`;
  })();
  const linePath = visible
    .map((b, i) => `${i === 0 ? "M" : "L"}${xAt(i).toFixed(1)},${yAt(b.close).toFixed(1)}`)
    .join(" ");

  const xTickIndices = [0, 0.25, 0.5, 0.75, 1]
    .map((t) => Math.round(t * (visible.length - 1)))
    .filter((v, idx, arr) => idx === 0 || v !== arr[idx - 1]);

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = e.clientX - rect.left - padLeft;
    if (relX < 0 || relX > plotW) {
      setHoverIdx(null);
      return;
    }
    const idx = Math.min(visible.length - 1, Math.max(0, Math.floor(relX / stepX)));
    setHoverIdx(idx);
  };

  return (
    <div className={cn("w-full space-y-2", className)}>
      {/* Interactive Controls Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-1">
          {(["30D", "60D", "120D", "ALL"] as WindowKey[]).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setWindowKey(k)}
              className={
                windowKey === k
                  ? "rounded border border-primary/50 bg-primary/15 px-2 py-0.5 font-semibold text-primary"
                  : "rounded border border-border bg-surface-2 px-2 py-0.5 font-medium text-muted-foreground hover:text-foreground"
              }
            >
              {k}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => setShowSma20((v) => !v)}
            className={cn(
              "inline-flex items-center gap-1 rounded border px-2 py-0.5 font-medium transition-colors",
              showSma20
                ? "border-[#55D6C2]/50 bg-[#55D6C2]/15 text-[#55D6C2]"
                : "border-border bg-surface-2 text-subtle hover:text-foreground",
            )}
          >
            <span className="h-0.5 w-2.5 rounded-full bg-[#55D6C2]" />
            SMA 20
          </button>
          <button
            type="button"
            onClick={() => setShowEma50((v) => !v)}
            className={cn(
              "inline-flex items-center gap-1 rounded border px-2 py-0.5 font-medium transition-colors",
              showEma50
                ? "border-[#7194FF]/50 bg-[#7194FF]/15 text-[#7194FF]"
                : "border-border bg-surface-2 text-subtle hover:text-foreground",
            )}
          >
            <span className="h-0.5 w-2.5 rounded-full bg-[#7194FF]" />
            EMA 50
          </button>
          <button
            type="button"
            onClick={() => setShowVolume((v) => !v)}
            className={cn(
              "rounded border px-2 py-0.5 font-medium transition-colors",
              showVolume
                ? "border-border bg-elevated text-foreground"
                : "border-border bg-surface-2 text-subtle hover:text-foreground",
            )}
          >
            Vol
          </button>
          <div className="ml-1 inline-flex rounded border border-border bg-surface-2 p-0.5">
            {(["candles", "area"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setViewMode(m)}
                className={cn(
                  "rounded px-1.5 py-0.5 text-[10px] font-medium capitalize transition-colors",
                  viewMode === m ? "bg-card text-foreground" : "text-subtle hover:text-foreground",
                )}
              >
                {m}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Live OHLCV Readout Strip */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-border/70 bg-surface-2/60 px-2.5 py-1.5 text-[11px] num">
        <span className="font-semibold text-foreground">{formatDate(activeBar.date)}</span>
        <span className="text-subtle">
          O <strong className="text-foreground">{formatPrice(activeBar.open, "INR")}</strong>
        </span>
        <span className="text-subtle">
          H <strong className="text-positive">{formatPrice(activeBar.high, "INR")}</strong>
        </span>
        <span className="text-subtle">
          L <strong className="text-negative">{formatPrice(activeBar.low, "INR")}</strong>
        </span>
        <span className="text-subtle">
          C <strong className="text-foreground">{formatPrice(activeBar.close, "INR")}</strong>
        </span>
        <span className={barChangePct >= 0 ? "font-semibold text-positive" : "font-semibold text-negative"}>
          {formatPercent(barChangePct)}
        </span>
        <span className="text-subtle">
          Vol <strong className="text-foreground">{formatCompact(activeBar.volume)}</strong>
        </span>
        {showSma20 && activeBar.sma20 !== null && (
          <span className="text-[#55D6C2]">SMA20 {formatPrice(activeBar.sma20, "INR")}</span>
        )}
        {showEma50 && activeBar.ema50 !== null && (
          <span className="text-[#7194FF]">EMA50 {formatPrice(activeBar.ema50, "INR")}</span>
        )}
      </div>

      {/* Responsive Sharp SVG Plot */}
      <div ref={containerRef} className="w-full overflow-hidden rounded-md border border-border/70 bg-app/60">
        <svg
          width={width}
          height={height}
          role="img"
          aria-label={`${symbol} OHLCV ${viewMode} chart`}
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoverIdx(null)}
          className="block w-full select-none"
        >
          <defs>
            <linearGradient id={areaGradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#55D6C2" stopOpacity={0.25} />
              <stop offset="100%" stopColor="#55D6C2" stopOpacity={0.01} />
            </linearGradient>
          </defs>

          {/* Horizontal Price Grid */}
          {gridLevels.map((g, idx) => (
            <g key={idx}>
              <line
                x1={padLeft}
                x2={padLeft + plotW}
                y1={g.y}
                y2={g.y}
                stroke="#28364A"
                strokeDasharray="3 3"
                strokeOpacity={0.55}
              />
              <text
                x={padLeft + plotW + 6}
                y={g.y + 3.5}
                fill="#93A7C0"
                fontSize={10}
                className="num"
              >
                {formatPrice(g.val, "INR", g.val >= 1000 ? 0 : 2)}
              </text>
            </g>
          ))}

          {/* Hover Vertical Crosshair */}
          {hoverIdx !== null && hoverIdx < visible.length && (
            <>
              <line
                x1={xAt(hoverIdx)}
                x2={xAt(hoverIdx)}
                y1={padTop}
                y2={padTop + innerH}
                stroke="#8FA3BC"
                strokeDasharray="2 3"
                strokeOpacity={0.55}
              />
              <line
                x1={padLeft}
                x2={padLeft + plotW}
                y1={yAt(activeBar.close)}
                y2={yAt(activeBar.close)}
                stroke="#8FA3BC"
                strokeDasharray="2 3"
                strokeOpacity={0.45}
              />
            </>
          )}

          {/* Price Series */}
          {viewMode === "area" ? (
            <>
              <path d={areaPath} fill={`url(#${areaGradId})`} />
              <path d={linePath} fill="none" stroke="#55D6C2" strokeWidth={1.8} />
            </>
          ) : (
            visible.map((b, i) => {
              const up = b.close >= b.open;
              const color = up ? "#32C48D" : "#EF6464";
              const cx = xAt(i);
              const yHigh = yAt(b.high);
              const yLow = yAt(b.low);
              const yTop = yAt(Math.max(b.open, b.close));
              const yBot = yAt(Math.min(b.open, b.close));
              const rectH = Math.max(1.5, yBot - yTop);
              return (
                <g key={b.date}>
                  <line x1={cx} x2={cx} y1={yHigh} y2={yLow} stroke={color} strokeWidth={1.1} />
                  <rect
                    x={cx - bodyW / 2}
                    y={yTop}
                    width={bodyW}
                    height={rectH}
                    rx={0.5}
                    fill={color}
                    opacity={hoverIdx === i ? 1 : 0.9}
                  />
                </g>
              );
            })
          )}

          {/* Moving Average Overlays */}
          {showSma20 && (
            <polyline
              points={buildPolyline((b) => b.sma20)}
              fill="none"
              stroke="#55D6C2"
              strokeWidth={1.4}
              strokeOpacity={0.92}
            />
          )}
          {showEma50 && (
            <polyline
              points={buildPolyline((b) => b.ema50)}
              fill="none"
              stroke="#7194FF"
              strokeWidth={1.4}
              strokeDasharray="4 2"
              strokeOpacity={0.92}
            />
          )}

          {/* Synchronized Volume Histogram */}
          {showVolume &&
            visible.map((b, i) => {
              const up = b.close >= b.open;
              const barH = Math.max(1, (b.volume / safeMaxVol) * volH);
              const cx = xAt(i);
              return (
                <rect
                  key={`v-${b.date}`}
                  x={cx - bodyW / 2}
                  y={volTop + volH - barH}
                  width={bodyW}
                  height={barH}
                  fill={up ? "#32C48D" : "#EF6464"}
                  opacity={hoverIdx === i ? 0.68 : 0.34}
                />
              );
            })}

          {/* Bottom Date Axis */}
          {xTickIndices.map((idx) => (
            <text
              key={`x-${idx}`}
              x={xAt(idx)}
              y={height - 6}
              textAnchor={idx === 0 ? "start" : idx === visible.length - 1 ? "end" : "middle"}
              fill="#93A7C0"
              fontSize={10}
            >
              {formatDate(visible[idx].date, { style: "short" })}
            </text>
          ))}
        </svg>
      </div>
    </div>
  );
}
