"use client";

import * as React from "react";
import Link from "next/link";
import { Pause, Play, Radio } from "lucide-react";

import { useQuantEdge } from "@/components/providers/quantedge-store";
import { getApiAccessToken, quantEdgeApi } from "@/lib/api-client";
import { cn } from "@/lib/utils";

interface TickerQuote {
  instrument_id: string;
  symbol: string;
  last_price: number;
  change_pct: number;
  source: "NSE CSV" | "SIM";
}

const FALLBACK_SYMBOLS = [
  "NSE:NIFTY50",
  "NSE:NIFTYBANK",
  "NSE:RELIANCE",
  "NSE:HDFCBANK",
  "NSE:ICICIBANK",
  "NSE:INFY",
  "NSE:TCS",
  "NSE:BHARTIARTL",
];

function formatInrCompact(price: number): string {
  return `₹${price.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function MarketTickerTape() {
  const { activeWorkspace, settings } = useQuantEdge();
  const [quotes, setQuotes] = React.useState<TickerQuote[]>([]);
  const [wsConnected, setWsConnected] = React.useState(false);
  const [paused, setPaused] = React.useState(false);

  const loadHttpFallback = React.useCallback(async () => {
    try {
      const [nseRes, simRes] = await Promise.allSettled([
        quantEdgeApi.getQuotes(FALLBACK_SYMBOLS, "nse_market_watch"),
        quantEdgeApi.getQuotes(FALLBACK_SYMBOLS, "quantedge_sample"),
      ]);
      const map = new Map<string, TickerQuote>();
      if (simRes.status === "fulfilled") {
        for (const q of simRes.value.quotes as Array<Record<string, unknown>>) {
          const id = String(q.instrument_id ?? "");
          map.set(id, {
            instrument_id: id,
            symbol: String(q.symbol ?? id.replace("NSE:", "")),
            last_price: Number(q.last_price ?? 0),
            change_pct: Number(q.change_pct ?? 0) * 100,
            source: "SIM",
          });
        }
      }
      if (nseRes.status === "fulfilled") {
        for (const q of nseRes.value.quotes as Array<Record<string, unknown>>) {
          const id = String(q.instrument_id ?? "");
          map.set(id, {
            instrument_id: id,
            symbol: String(q.symbol ?? id.replace("NSE:", "")),
            last_price: Number(q.last_price ?? 0),
            change_pct: Number(q.change_pct ?? 0) * 100,
            source: "NSE CSV",
          });
        }
      }
      const ordered = FALLBACK_SYMBOLS.map((id) => map.get(id)).filter(
        (x): x is TickerQuote => Boolean(x),
      );
      if (ordered.length > 0) setQuotes(ordered);
    } catch {
      // Quiet fallback — ticker stays hidden if both WS and HTTP fail
    }
  }, []);

  React.useEffect(() => {
    let closed = false;
    let receivedWsTicker = false;
    let ws: WebSocket | null = null;
    let fallbackTimer: number | undefined;

    if (typeof window !== "undefined") {
      const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
      const params = new URLSearchParams({
        workspace_id: activeWorkspace.id,
        subscribe_ticker: "1",
      });
      const token = getApiAccessToken();
      if (token) params.set("token", token);
      const url = `${proto}//${window.location.host}/api/v1/ws?${params.toString()}`;
      try {
        ws = new WebSocket(url);
        ws.onopen = () => {
          if (!closed) setWsConnected(true);
        };
        ws.onmessage = (ev) => {
          if (closed) return;
          try {
            const msg = JSON.parse(ev.data) as {
              type?: string;
              data?: { quotes?: TickerQuote[] };
            };
            if (msg.type === "market.ticker" && Array.isArray(msg.data?.quotes)) {
              receivedWsTicker = true;
              if (fallbackTimer !== undefined) {
                window.clearTimeout(fallbackTimer);
                fallbackTimer = undefined;
              }
              setQuotes(msg.data.quotes);
            }
          } catch {
            // ignore malformed frame
          }
        };
        ws.onerror = () => {
          if (!closed) {
            setWsConnected(false);
            if (!receivedWsTicker) void loadHttpFallback();
          }
        };
        ws.onclose = () => {
          if (!closed) setWsConnected(false);
        };
      } catch {
        // Fallback timer below populates HTTP quotes asynchronously
      }
    }

    fallbackTimer = window.setTimeout(() => {
      if (!closed && !receivedWsTicker) void loadHttpFallback();
    }, 900);

    return () => {
      closed = true;
      if (fallbackTimer !== undefined) window.clearTimeout(fallbackTimer);
      if (ws) ws.close();
    };
  }, [activeWorkspace.id, loadHttpFallback]);

  if (quotes.length === 0) return null;

  const isStatic = settings.reduceMotion;
  const items = isStatic ? quotes : [...quotes, ...quotes];

  return (
    <div
      className="flex h-8 w-full shrink-0 items-center border-b border-border/80 bg-sidebar/75 text-[11px]"
      role="region"
      aria-label="NSE Live Market Ticker Tape"
    >
      <div className="flex h-full shrink-0 items-center gap-1.5 border-r border-border/70 bg-surface/70 px-2.5">
        <Radio
          className={cn(
            "size-3",
            wsConnected ? "text-positive animate-pulse" : "text-warning",
          )}
        />
        <span className="font-mono text-[10px] font-semibold tracking-wider text-foreground uppercase">
          {wsConnected ? "WS Live" : "Snapshot"}
        </span>
      </div>

      <div
        className={cn(
          "min-w-0 flex-1 overflow-hidden",
          isStatic && "overflow-x-auto scrollbar-thin",
        )}
      >
        <div
          className={cn(
            "flex items-center gap-1.5 px-2",
            !isStatic && "qe-ticker-track",
          )}
          data-paused={paused ? "true" : "false"}
        >
          {items.map((q, idx) => {
            const up = q.change_pct >= 0;
            return (
              <Link
                key={`${q.instrument_id}-${idx}`}
                href={`/markets?symbol=${encodeURIComponent(q.instrument_id)}`}
                className="inline-flex shrink-0 items-center gap-1.5 rounded px-2 py-0.5 transition-colors hover:bg-surface-2/80"
              >
                <span className="font-semibold text-foreground">{q.symbol}</span>
                <span className="font-mono text-muted-foreground num">
                  {formatInrCompact(q.last_price)}
                </span>
                <span
                  className={cn(
                    "font-mono text-[10px] font-semibold num",
                    up ? "text-positive" : "text-negative",
                  )}
                >
                  {up ? "+" : ""}
                  {q.change_pct.toFixed(2)}%
                </span>
                <span className="rounded bg-surface-2/80 px-1 py-0 text-[9px] text-subtle">
                  {q.source}
                </span>
              </Link>
            );
          })}
        </div>
      </div>

      {!isStatic && (
        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          aria-label={paused ? "Resume ticker scroll" : "Pause ticker scroll"}
          title={paused ? "Resume ticker" : "Pause ticker"}
          className="flex h-full shrink-0 items-center border-l border-border/70 px-2 text-subtle transition-colors hover:bg-surface-2 hover:text-foreground"
        >
          {paused ? <Play className="size-3" /> : <Pause className="size-3" />}
        </button>
      )}
    </div>
  );
}
