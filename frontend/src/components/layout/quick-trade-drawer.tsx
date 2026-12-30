"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, CheckCircle2, ShieldAlert, Zap } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { quantEdgeApi, type BackendOrderPreviewResponse } from "@/lib/api-client";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";

const QUICK_SYMBOLS = [
  "NSE:RELIANCE",
  "NSE:HDFCBANK",
  "NSE:ICICIBANK",
  "NSE:INFY",
  "NSE:TCS",
  "NSE:SBIN",
  "NSE:BHARTIARTL",
  "NSE:ITC",
  "NSE:LT",
  "NSE:BAJFINANCE",
];

interface QuickTradeDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function QuickTradeDrawer({ open, onOpenChange }: QuickTradeDrawerProps) {
  const [symbol, setSymbol] = React.useState("NSE:RELIANCE");
  const [side, setSide] = React.useState<"BUY" | "SELL">("BUY");
  const [orderType, setOrderType] = React.useState<"MARKET" | "LIMIT">("MARKET");
  const [quantity, setQuantity] = React.useState("10");
  const [limitPrice, setLimitPrice] = React.useState("");
  const [preview, setPreview] = React.useState<BackendOrderPreviewResponse | null>(null);
  const [previewing, setPreviewing] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [lastOrderId, setLastOrderId] = React.useState<string | null>(null);

  const parsedQty = Math.max(1, Math.floor(Number(quantity) || 1));

  const handlePreview = React.useCallback(async () => {
    setPreviewing(true);
    setLastOrderId(null);
    try {
      const res = await quantEdgeApi.previewPaperOrder({
        instrument_id: symbol,
        side,
        order_type: orderType,
        quantity: parsedQty,
        limit_price: orderType === "LIMIT" && Number(limitPrice) > 0 ? Number(limitPrice) : undefined,
        provider_id: "nse_market_watch",
      });
      setPreview(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not preview order risk & charges");
    } finally {
      setPreviewing(false);
    }
  }, [symbol, side, orderType, parsedQty, limitPrice]);

  const handlePlaceOrder = async () => {
    setSubmitting(true);
    try {
      const res = await quantEdgeApi.placePaperOrder({
        instrument_id: symbol,
        side,
        order_type: orderType,
        quantity: parsedQty,
        limit_price: orderType === "LIMIT" && Number(limitPrice) > 0 ? Number(limitPrice) : undefined,
        provider_id: "nse_market_watch",
        strategy_id: "quick-trade",
      });
      const orderObj = (res.order ?? res) as {
        id?: string;
        status?: string;
        rejection_reason?: string | null;
      };
      const orderId = String(orderObj.id ?? "submitted");
      const status = String(orderObj.status ?? "SUBMITTED");
      setLastOrderId(orderId);
      if (status === "REJECTED") {
        toast.error(orderObj.rejection_reason ?? "Order rejected by pre-trade risk engine");
      } else {
        toast.success(`${side} ${parsedQty} ${symbol.replace("NSE:", "")} — ${status}`);
      }
      setPreview(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Paper order submission failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full max-w-md border-l border-border bg-card p-6 sm:max-w-md"
      >
        <SheetHeader className="space-y-1 p-0">
          <SheetTitle className="flex items-center gap-2 text-base font-semibold text-foreground">
            <Zap className="size-4 text-primary" />
            Quick Paper Trade
          </SheetTitle>
          <SheetDescription className="text-xs text-muted-foreground">
            Instant simulated ₹10L NSE order ticket with live risk &amp; statutory charge preview. No real money.
          </SheetDescription>
        </SheetHeader>

        <div className="mt-5 space-y-4 text-xs">
          {/* BUY / SELL toggle */}
          <div className="grid grid-cols-2 gap-1.5 rounded-md border border-border bg-surface p-1">
            {(["BUY", "SELL"] as const).map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={side === s}
                onClick={() => {
                  setSide(s);
                  setPreview(null);
                }}
                className={cn(
                  "rounded py-1.5 text-xs font-semibold transition-colors",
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

          <div className="space-y-1.5">
            <Label htmlFor="qt-symbol" className="text-xs">NSE Instrument</Label>
            <Select
              value={symbol}
              onValueChange={(v) => {
                setSymbol(v);
                setPreview(null);
              }}
            >
              <SelectTrigger id="qt-symbol" className="h-9 bg-surface-2 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {QUICK_SYMBOLS.map((s) => (
                  <SelectItem key={s} value={s} className="text-xs">
                    {s.replace("NSE:", "")} <span className="ml-1 text-subtle">NSE</span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="qt-type" className="text-xs">Order Type</Label>
              <Select
                value={orderType}
                onValueChange={(v) => {
                  setOrderType(v as "MARKET" | "LIMIT");
                  setPreview(null);
                }}
              >
                <SelectTrigger id="qt-type" className="h-9 bg-surface-2 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="MARKET">MARKET</SelectItem>
                  <SelectItem value="LIMIT">LIMIT</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="qt-qty" className="text-xs">Quantity (Shares)</Label>
              <Input
                id="qt-qty"
                type="number"
                min={1}
                max={10000}
                value={quantity}
                onChange={(e) => {
                  setQuantity(e.target.value);
                  setPreview(null);
                }}
                className="h-9 bg-surface-2 text-xs num"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[5, 10, 25, 50, 100].map((q) => (
              <button
                key={q}
                type="button"
                aria-pressed={parsedQty === q}
                onClick={() => {
                  setQuantity(String(q));
                  setPreview(null);
                }}
                className={cn(
                  "rounded border px-2 py-0.5 font-mono text-[11px] transition-colors",
                  parsedQty === q
                    ? "border-primary bg-primary/15 text-primary"
                    : "border-border bg-surface text-muted-foreground hover:text-foreground",
                )}
              >
                {q}
              </button>
            ))}
          </div>

          {orderType === "LIMIT" && (
            <div className="space-y-1.5">
              <Label htmlFor="qt-limit" className="text-xs">Limit Price (₹)</Label>
              <Input
                id="qt-limit"
                type="number"
                step="0.05"
                placeholder="e.g. 1220.00"
                value={limitPrice}
                onChange={(e) => {
                  setLimitPrice(e.target.value);
                  setPreview(null);
                }}
                className="h-9 bg-surface-2 text-xs num"
              />
            </div>
          )}

          <div className="flex gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              disabled={previewing}
              onClick={() => void handlePreview()}
            >
              {previewing ? "Checking Risk..." : "Preview Risk & Costs"}
            </Button>
            <Button
              type="button"
              className={cn(
                "flex-1",
                side === "SELL" && "bg-negative text-background hover:bg-negative/90",
              )}
              disabled={submitting || (preview !== null && !preview.approved)}
              onClick={() => void handlePlaceOrder()}
            >
              {submitting ? "Submitting..." : `${side} ${parsedQty} Paper`}
            </Button>
          </div>

          {preview && (
            <div
              className={cn(
                "space-y-2 rounded-md border p-3",
                preview.approved
                  ? "border-positive/40 bg-positive/5"
                  : "border-negative/40 bg-negative/5",
              )}
            >
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 font-semibold text-foreground">
                  {preview.approved ? (
                    <CheckCircle2 className="size-3.5 text-positive" />
                  ) : (
                    <ShieldAlert className="size-3.5 text-negative" />
                  )}
                  {preview.approved ? "Pre-Trade Risk Approved" : "Blocked by Risk Guardrails"}
                </span>
                <span className="rounded bg-surface-2 px-1.5 py-0.5 text-[10px] text-subtle">
                  {preview.exchange} · Paper
                </span>
              </div>
              {preview.rejection_reason && (
                <p className="text-[11px] text-negative">{preview.rejection_reason}</p>
              )}
              <div className="grid grid-cols-2 gap-y-1 text-[11px] num">
                <span className="text-subtle">Reference Price</span>
                <span className="text-right font-medium text-foreground">
                  {formatMoney(preview.reference_price, { decimals: 2 })}
                </span>
                <span className="text-subtle">Estimated Notional</span>
                <span className="text-right font-medium text-foreground">
                  {formatMoney(preview.order_notional_inr, { decimals: 2 })}
                </span>
                <span className="text-subtle">Brokerage + STT + GST + Stamp</span>
                <span className="text-right font-medium text-warning">
                  {formatMoney(preview.cost_breakdown.total, { decimals: 2 })}
                </span>
                <span className="text-subtle">Projected Exposure</span>
                <span className="text-right font-semibold text-foreground">
                  {(preview.projected_exposure_pct * 100).toFixed(1)}%
                </span>
              </div>
            </div>
          )}

          {lastOrderId && (
            <div className="flex items-center justify-between rounded-md border border-primary/40 bg-primary/10 px-3 py-2 text-[11px]">
              <span className="font-mono text-primary">Order {lastOrderId} submitted</span>
              <div className="flex gap-2">
                <Link
                  href="/positions"
                  onClick={() => onOpenChange(false)}
                  className="inline-flex items-center gap-0.5 font-semibold text-foreground hover:underline"
                >
                  Positions
                  <ArrowUpRight className="size-3" />
                </Link>
                <Link
                  href="/orders"
                  onClick={() => onOpenChange(false)}
                  className="inline-flex items-center gap-0.5 font-semibold text-foreground hover:underline"
                >
                  Orders
                  <ArrowUpRight className="size-3" />
                </Link>
              </div>
            </div>
          )}

          <div className="border-t border-border/60 pt-3 text-[11px] text-subtle">
            Tip: Press <kbd className="rounded border border-border bg-surface px-1 py-0.5 font-mono text-[10px]">Shift</kbd>+<kbd className="rounded border border-border bg-surface px-1 py-0.5 font-mono text-[10px]">T</kbd> anytime to open Quick Trade. For TWAP, VWAP, or Iceberg slicing, open the{" "}
            <Link
              href="/execution"
              onClick={() => onOpenChange(false)}
              className="text-primary hover:underline"
            >
              Execution Center
            </Link>
            .
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
