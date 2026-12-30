"use client";

import * as React from "react";
import Link from "next/link";
import { Activity, AlertTriangle, CheckCircle2, Pause, Play, RefreshCw, RotateCcw, ShieldAlert, Sparkles } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/layout/page-header";
import { useQuantEdge } from "@/components/providers/quantedge-store";
import { ActionClarityBar, ActionHint } from "@/components/shared/action-clarity";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useQuantEdgeWs, type QuantEdgeWsEvent } from "@/hooks/use-quantedge-ws";
import {
  quantEdgeApi,
  type BackendOrderPreviewResponse,
  type BackendPaperWorkerStatus,
  type BackendStrategy,
  type ExecutionAlgoPlan,
  type PaperAccountSnapshot,
} from "@/lib/api-client";
import { formatMoney, formatPercent } from "@/lib/format";

const NSE_CASH_SYMBOLS = [
  "NSE:RELIANCE",
  "NSE:HDFCBANK",
  "NSE:ICICIBANK",
  "NSE:INFY",
  "NSE:TCS",
  "NSE:SBIN",
  "NSE:ITC",
  "NSE:LT",
  "NSE:AXISBANK",
  "NSE:BHARTIARTL",
  "NSE:TATAMOTORS",
  "NSE:MARUTI",
  "NSE:SUNPHARMA",
  "NSE:WIPRO",
  "NSE:BAJFINANCE",
];

export default function ExecutionCenterPage() {
  const { activeUserId, activeWorkspace } = useQuantEdge();
  const [account, setAccount] = React.useState<PaperAccountSnapshot | null>(null);
  const [orders, setOrders] = React.useState<Record<string, unknown>[]>([]);
  const [positions, setPositions] = React.useState<Record<string, unknown>[]>([]);
  const [strategies, setStrategies] = React.useState<BackendStrategy[]>([]);
  const [worker, setWorker] = React.useState<BackendPaperWorkerStatus | null>(null);
  const [offline, setOffline] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [resetOpen, setResetOpen] = React.useState(false);
  const [confirmOrderOpen, setConfirmOrderOpen] = React.useState(false);
  const [confirmKillOpen, setConfirmKillOpen] = React.useState(false);

  // Order ticket state
  const [quoteProvider, setQuoteProvider] = React.useState<
    "nse_market_watch" | "yahoo_finance" | "quantedge_sample"
  >("nse_market_watch");
  const [instrumentId, setInstrumentId] = React.useState("NSE:RELIANCE");
  const [side, setSide] = React.useState<"BUY" | "SELL">("BUY");
  const [orderType, setOrderType] = React.useState<"MARKET" | "LIMIT" | "STOP" | "STOP_LIMIT">("MARKET");
  const [quantity, setQuantity] = React.useState(25);
  const [limitPrice, setLimitPrice] = React.useState("");
  const [stopPrice, setStopPrice] = React.useState("");
  const [riskStopPct, setRiskStopPct] = React.useState(2);
  const [refPrice, setRefPrice] = React.useState<number | null>(null);
  const [quoteMissing, setQuoteMissing] = React.useState(false);
  const [preview, setPreview] = React.useState<BackendOrderPreviewResponse | null>(null);

  const instrumentOptions = React.useMemo(() => {
    if (!instrumentId || NSE_CASH_SYMBOLS.includes(instrumentId)) return NSE_CASH_SYMBOLS;
    return [instrumentId, ...NSE_CASH_SYMBOLS];
  }, [instrumentId]);

  React.useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const qSym = params.get("symbol");
    const qSide = params.get("side")?.toUpperCase();
    if (!qSym && qSide !== "BUY" && qSide !== "SELL") return;
    const timer = window.setTimeout(() => {
      if (qSym) {
        const clean = qSym.trim().toUpperCase();
        const normalized = clean.includes(":") ? clean : `NSE:${clean}`;
        setInstrumentId(normalized);
        if (normalized.startsWith("BSE:")) {
          setQuoteProvider("quantedge_sample");
        }
      }
      if (qSide === "BUY" || qSide === "SELL") {
        setSide(qSide);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  // Execution Algos Simulator (TWAP / VWAP / ICEBERG)
  const [algoType, setAlgoType] = React.useState<"TWAP" | "VWAP" | "ICEBERG">("TWAP");
  const [algoQty, setAlgoQty] = React.useState("50");
  const [algoSlices, setAlgoSlices] = React.useState("5");
  const [algoDuration, setAlgoDuration] = React.useState("30");
  const [algoBusy, setAlgoBusy] = React.useState(false);
  const [algoPlan, setAlgoPlan] = React.useState<ExecutionAlgoPlan | null>(null);

  const numLimit = Number(limitPrice);
  const numStop = Number(stopPrice);
  const needsLimit = orderType === "LIMIT" || orderType === "STOP_LIMIT";
  const needsStop = orderType === "STOP" || orderType === "STOP_LIMIT";
  const previewParamsMissing =
    quoteMissing || (needsLimit && !(numLimit > 0)) || (needsStop && !(numStop > 0));

  React.useEffect(() => {
    let active = true;
    if (previewParamsMissing) {
      return;
    }
    const timer = setTimeout(() => {
      quantEdgeApi
        .previewPaperOrder({
          instrument_id: instrumentId,
          side,
          order_type: orderType,
          quantity: Math.max(1, quantity),
          limit_price: needsLimit && numLimit > 0 ? numLimit : undefined,
          stop_price: needsStop && numStop > 0 ? numStop : undefined,
          provider_id: quoteProvider,
        })
        .then((res) => {
          if (active) setPreview(res);
        })
        .catch(() => {
          if (active) setPreview(null);
        });
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [
    instrumentId,
    side,
    orderType,
    quantity,
    numLimit,
    numStop,
    needsLimit,
    needsStop,
    quoteProvider,
    previewParamsMissing,
    activeWorkspace.id,
    activeUserId,
  ]);
  const activePreview = previewParamsMissing ? null : preview;

  React.useEffect(() => {
    let active = true;
    quantEdgeApi
      .getQuotes([instrumentId], quoteProvider)
      .then((res) => {
        if (!active) return;
        const first = res.quotes[0] as { last_price?: number } | undefined;
        if (typeof first?.last_price === "number") {
          setRefPrice(first.last_price);
          setQuoteMissing(false);
        } else {
          setRefPrice(null);
          setQuoteMissing(true);
        }
      })
      .catch(() => {
        if (!active) return;
        setRefPrice(null);
        setQuoteMissing(true);
      });
    return () => {
      active = false;
    };
  }, [instrumentId, quoteProvider]);

  const roundTick = (price: number) => (Math.round(price * 20) / 20).toFixed(2);
  const availableCash = account?.available_cash ?? 1_000_000;
  const totalEquity = account?.total_equity ?? 1_000_000;
  const riskPerTradePct = account?.risk_limits.risk_per_trade_pct ?? 0.005;
  const effectivePrice =
    (orderType === "LIMIT" || orderType === "STOP_LIMIT") && limitPrice && Number(limitPrice) > 0
      ? Number(limitPrice)
      : orderType === "STOP" && stopPrice && Number(stopPrice) > 0
        ? Number(stopPrice)
        : refPrice;
  const estimatedOrderValue = effectivePrice ? effectivePrice * quantity : null;
  const equityPct =
    estimatedOrderValue && totalEquity > 0 ? (estimatedOrderValue / totalEquity) * 100 : null;

  const handleSizeByRisk = () => {
    if (!effectivePrice || effectivePrice <= 0) {
      toast.info("Wait for a reference price before auto-sizing.");
      return;
    }
    const riskBudgetInr = totalEquity * riskPerTradePct;
    const riskPerShare = effectivePrice * (riskStopPct / 100);
    const maxCashShares = Math.max(1, Math.floor(availableCash / effectivePrice));
    const sizedQty = Math.max(1, Math.min(maxCashShares, Math.floor(riskBudgetInr / riskPerShare)));
    setQuantity(sizedQty);
    toast.success(
      `Max risk ${formatMoney(riskBudgetInr, { decimals: 0 })} at ${riskStopPct}% stop → ${sizedQty} shares`,
    );
  };

  const applyTicketPreset = (preset: {
    label: string;
    instrumentId: string;
    side: "BUY" | "SELL";
    orderType: "MARKET" | "LIMIT" | "STOP" | "STOP_LIMIT";
    quantity: number;
    limitOffsetPct?: number;
  }) => {
    setInstrumentId(preset.instrumentId);
    setSide(preset.side);
    setOrderType(preset.orderType);
    setQuantity(preset.quantity);
    setStopPrice("");
    if (preset.orderType === "LIMIT") {
      const offset = preset.limitOffsetPct ?? -0.01;
      if (preset.instrumentId === instrumentId && refPrice) {
        setLimitPrice(roundTick(refPrice * (1 + offset)));
      } else {
        setLimitPrice("");
        quantEdgeApi
          .getQuotes([preset.instrumentId], quoteProvider)
          .then((res) => {
            const q = res.quotes[0] as { last_price?: number } | undefined;
            if (typeof q?.last_price === "number") {
              setLimitPrice(roundTick(q.last_price * (1 + offset)));
            }
          })
          .catch(() => {});
      }
    } else {
      setLimitPrice("");
    }
    toast.info(`Autofilled "${preset.label}"`);
  };

  const refresh = React.useCallback(async () => {
    try {
      const [acct, posRes, ordRes, workerRes, stratRes] = await Promise.all([
        quantEdgeApi.getPaperAccount(),
        quantEdgeApi.getPaperPositions(),
        quantEdgeApi.getPaperOrders(),
        quantEdgeApi.getPaperWorkerStatus().catch(() => null),
        quantEdgeApi.listStrategies().catch(() => null),
      ]);
      setAccount(acct);
      setPositions(posRes.positions as unknown as Record<string, unknown>[]);
      setOrders(ordRes.orders as unknown as Record<string, unknown>[]);
      if (workerRes) setWorker(workerRes);
      if (stratRes) setStrategies(stratRes.strategies);
      setOffline(false);
    } catch {
      setOffline(true);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    Promise.all([
      quantEdgeApi.getPaperAccount(),
      quantEdgeApi.getPaperPositions(),
      quantEdgeApi.getPaperOrders(),
      quantEdgeApi.getPaperWorkerStatus().catch(() => null),
      quantEdgeApi.listStrategies().catch(() => null),
    ])
      .then(([acct, posRes, ordRes, workerRes, stratRes]) => {
        if (!active) return;
        setAccount(acct);
        setPositions(posRes.positions as unknown as Record<string, unknown>[]);
        setOrders(ordRes.orders as unknown as Record<string, unknown>[]);
        if (workerRes) setWorker(workerRes);
        if (stratRes) setStrategies(stratRes.strategies);
        setOffline(false);
      })
      .catch(() => {
        if (active) setOffline(true);
      });
    return () => {
      active = false;
    };
  }, [activeWorkspace.id, activeUserId]);

  const handleLifecycleChange = async (strategy: BackendStrategy, targetStatus: string) => {
    setBusy(true);
    try {
      await quantEdgeApi.updateStrategyLifecycle(strategy.id, targetStatus);
      toast.success(`${strategy.name} → ${targetStatus.replaceAll("_", " ").toUpperCase()}`);
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update strategy status");
    } finally {
      setBusy(false);
    }
  };

  const handleWsEvent = React.useCallback(
    (evt: QuantEdgeWsEvent) => {
      if (
        evt.type.startsWith("order.") ||
        evt.type === "algo.executed" ||
        evt.type === "risk.updated" ||
        evt.type === "worker.cycle"
      ) {
        void refresh();
      }
    },
    [refresh],
  );
  const { connected: wsConnected } = useQuantEdgeWs(activeWorkspace.id, handleWsEvent);

  const handlePlanAlgo = async () => {
    setAlgoBusy(true);
    try {
      const res = await quantEdgeApi.planExecutionAlgo({
        instrument_id: instrumentId,
        side,
        algo_type: algoType,
        total_quantity: Math.max(2, Number(algoQty) || 50),
        slices: Math.max(2, Math.min(12, Number(algoSlices) || 5)),
        duration_minutes: Math.max(1, Number(algoDuration) || 30),
        provider_id: quoteProvider,
      });
      setAlgoPlan(res);
      toast.success(`Planned ${res.slices_count} ${res.algo_type} slices for ${instrumentId}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to plan algo schedule");
    } finally {
      setAlgoBusy(false);
    }
  };

  const handleExecuteAlgo = async () => {
    setAlgoBusy(true);
    try {
      const res = await quantEdgeApi.executeExecutionAlgo({
        instrument_id: instrumentId,
        side,
        algo_type: algoType,
        total_quantity: Math.max(2, Number(algoQty) || 50),
        slices: Math.max(2, Math.min(12, Number(algoSlices) || 5)),
        duration_minutes: Math.max(1, Number(algoDuration) || 30),
        provider_id: quoteProvider,
      });
      setAlgoPlan(res.plan);
      toast.success(
        `Executed ${res.executed_slices}/${res.plan.slices_count} ${res.plan.algo_type} slices · ${res.total_filled_quantity} shares filled`,
      );
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to execute algo slices");
    } finally {
      setAlgoBusy(false);
    }
  };

  const handleSubmitOrder = (e: React.FormEvent) => {
    e.preventDefault();
    setConfirmOrderOpen(true);
  };

  const confirmAndRouteOrder = async () => {
    setBusy(true);
    try {
      const needsLimit = orderType === "LIMIT" || orderType === "STOP_LIMIT";
      const needsStop = orderType === "STOP" || orderType === "STOP_LIMIT";
      const res = await quantEdgeApi.placePaperOrder({
        instrument_id: instrumentId,
        side,
        order_type: orderType,
        quantity: Number(quantity),
        limit_price: needsLimit && limitPrice ? Number(limitPrice) : undefined,
        stop_price: needsStop && stopPrice ? Number(stopPrice) : undefined,
        provider_id: quoteProvider,
      });
      if (res.status === "REJECTED") {
        toast.error(`Order Rejected: ${String(res.rejection_reason ?? "Risk check failed")}`);
      } else {
        toast.success(`Paper order ${String(res.id)} · ${String(res.status)}`);
      }
      setConfirmOrderOpen(false);
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to submit paper order");
    } finally {
      setBusy(false);
    }
  };

  const requestKillSwitchToggle = () => {
    if (!account) return;
    if (!account.risk_limits.kill_switch_active) {
      setConfirmKillOpen(true);
      return;
    }
    void toggleKillSwitch();
  };

  const toggleKillSwitch = async () => {
    if (!account) return;
    const next = !account.risk_limits.kill_switch_active;
    try {
      const updated = await quantEdgeApi.updateRiskConfig({ kill_switch_active: next });
      setAccount(updated);
      setConfirmKillOpen(false);
      toast[next ? "error" : "success"](
        next ? "EMERGENCY KILL SWITCH ACTIVATED" : "Kill Switch released — paper trading resumed",
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to toggle Kill Switch");
    }
  };

  const runStrategyCycle = async () => {
    setBusy(true);
    try {
      const res = await quantEdgeApi.evaluateStrategies();
      toast.success(
        `Evaluated ${res.evaluated_strategies} deployed strategies · ${res.executed_orders.length} simulated orders routed`,
      );
      await refresh();
    } catch {
      toast.error("Failed to evaluate strategies (check backend)");
    } finally {
      setBusy(false);
    }
  };

  const handleSeedDemo = async () => {
    setBusy(true);
    try {
      const d = await quantEdgeApi.seedDemoPaper();
      if (d.already_seeded) {
        toast.info("Demo trades are already loaded on this ₹10L account (use Reset ₹10L to re-run).");
      } else {
        toast.success("Loaded 3 sample NSE paper trades on ₹10L account");
      }
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to seed demo trades");
    } finally {
      setBusy(false);
    }
  };

  const handleMatchOrders = async () => {
    setBusy(true);
    try {
      const res = await quantEdgeApi.matchPaperOrders({ shock_bps: 0 });
      toast.success(
        `Revalued ${res.positions_revalued} position(s) · ${res.matched_orders.length} order(s) matched · ${res.remaining_open_orders} still open`,
      );
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to match open orders");
    } finally {
      setBusy(false);
    }
  };

  const handleResetAccount = async () => {
    setBusy(true);
    try {
      await quantEdgeApi.resetPaperAccount();
      toast.success("Paper account reset to ₹10,00,000.00 with clean reconciled ledger");
      setResetOpen(false);
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to reset paper account");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Execution Center"
        description="₹10,00,000 simulated paper trading engine with pre-trade risk enforcement, accounting ledger reconciliation and kill switch."
        badge={
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusBadge label="SIMULATED PAPER TRADING ONLY" tone="warning" dot />
            <StatusBadge
              label={wsConnected ? "LIVE STREAM" : "POLLING"}
              tone={wsConnected ? "positive" : "neutral"}
              dot
            />
          </div>
        }
        actions={
          <>
            <ActionHint tip="Populates 3 virtual NSE paper trades (RELIANCE & HDFCBANK) at live NSE CSV prices. Zero real money.">
              <Button variant="outline" size="sm" onClick={() => void handleSeedDemo()} disabled={busy || offline}>
                <Sparkles className="size-3.5" />
                Load Sample Trades
              </Button>
            </ActionHint>
            <ActionHint tip="Wipes all simulated orders, positions & ledger entries and resets cash back to ₹10,00,000.00 INR.">
              <Button variant="outline" size="sm" onClick={() => setResetOpen(true)} disabled={busy || offline}>
                <RotateCcw className="size-3.5" />
                Reset ₹10L
              </Button>
            </ActionHint>
            <ActionHint tip="Checks working Limit/Stop/Stop-Limit paper orders against the latest selected quote feed and fills triggered orders.">
              <Button variant="outline" size="sm" onClick={() => void handleMatchOrders()} disabled={busy || offline}>
                <Activity className="size-3.5" />
                Match Open Orders
              </Button>
            </ActionHint>
            <Button variant="outline" size="sm" onClick={() => void refresh()}>
              <RefreshCw className="size-3.5" />
              Reconcile
            </Button>
            <Button variant="outline" size="sm" onClick={runStrategyCycle} disabled={busy || offline}>
              <Play className="size-3.5" />
              Run Strategy Cycle
            </Button>
            <Button
              variant={account?.risk_limits.kill_switch_active ? "default" : "destructive"}
              size="sm"
              onClick={requestKillSwitchToggle}
              disabled={!account}
            >
              <ShieldAlert className="size-3.5" />
              {account?.risk_limits.kill_switch_active ? "Release Kill Switch" : "Kill Switch"}
            </Button>
          </>
        }
      />

      <Dialog open={confirmOrderOpen} onOpenChange={setConfirmOrderOpen}>
        <DialogContent className="border-border bg-surface sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">Preview Simulated Paper Order</DialogTitle>
            <DialogDescription className="text-xs">
              Review parameters before routing to{" "}
              <code className="text-foreground">{account?.account_id ?? activeWorkspace.id}</code>.
              No real money or brokerage order is sent.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 rounded-md border border-border bg-surface-2/60 p-3 text-xs">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Instrument</span>
              <span className="font-semibold text-foreground">{instrumentId}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Action</span>
              <span className={side === "BUY" ? "font-semibold text-positive" : "font-semibold text-negative"}>
                {side} · {orderType}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Quantity</span>
              <span className="font-semibold text-foreground num">{quantity} shares</span>
            </div>
            {(orderType === "STOP" || orderType === "STOP_LIMIT") && stopPrice && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Stop Trigger</span>
                <span className="font-semibold text-foreground num">₹{stopPrice}</span>
              </div>
            )}
            {(orderType === "LIMIT" || orderType === "STOP_LIMIT") && limitPrice && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Limit Price</span>
                <span className="font-semibold text-foreground num">₹{limitPrice}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-border/60 pt-2">
              <span className="text-muted-foreground">Risk Guardrails</span>
              <span className="text-[11px] text-subtle">
                Max {((account?.risk_limits.max_portfolio_exposure_pct ?? 0.7) * 100).toFixed(0)}% exp ·{" "}
                ₹{(account?.risk_limits.daily_loss_limit_inr ?? 10000).toLocaleString("en-IN")} daily cap
              </span>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setConfirmOrderOpen(false)} disabled={busy}>
              Edit Order
            </Button>
            <Button size="sm" onClick={() => void confirmAndRouteOrder()} disabled={busy}>
              {busy ? "Routing..." : `Confirm ${side} Paper Order`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={confirmKillOpen} onOpenChange={setConfirmKillOpen}>
        <DialogContent className="border-border bg-surface sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base text-negative">
              <ShieldAlert className="size-4" />
              Activate Emergency Kill Switch?
            </DialogTitle>
            <DialogDescription className="text-xs">
              This immediately blocks all new simulated paper orders and strategy evaluations for{" "}
              <code className="text-foreground">{account?.account_id ?? activeWorkspace.id}</code>{" "}
              until manually released. Logged in Audit Logs &amp; Notifications.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setConfirmKillOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" size="sm" onClick={() => void toggleKillSwitch()}>
              Activate Kill Switch
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={resetOpen} onOpenChange={setResetOpen}>
        <DialogContent className="border-border bg-surface sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">Reset Simulated Paper Account?</DialogTitle>
            <DialogDescription className="text-xs">
              This clears all simulated positions, orders, executions and ledger entries for{" "}
              <code>{account?.account_id ?? activeWorkspace.id}</code> and restores the balance to{" "}
              <strong>₹10,00,000.00 INR</strong>. This action is recorded in the audit log.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setResetOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" size="sm" onClick={() => void handleResetAccount()} disabled={busy}>
              Confirm Reset to ₹10,00,000
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {offline && (
        <div className="flex items-start gap-2.5 rounded-lg border border-warning/40 bg-warning/10 px-3.5 py-2.5 text-xs">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />
          <p className="text-muted-foreground">
            <strong className="font-semibold text-foreground">Backend Offline:</strong> Start the
            FastAPI server (`uvicorn app.main:app --port 8000`) in `backend/` to execute simulated
            orders against the ₹10,00,000 paper trading ledger.
          </p>
        </div>
      )}

      <ActionClarityBar
        dataLabel="Virtual ₹10,00,000 Paper Account · NSE CSV Quotes"
        dataTone="warning"
        items={[
          { action: "Submit Order", outcome: "Pre-trade risk check, virtual fill + NSE taxes, updates Positions & Portfolio" },
          { action: "TWAP / VWAP / Iceberg", outcome: "Splits order into timed child slices and fills them sequentially" },
          { action: "Set SL / Exit", outcome: "Pre-fills a protective -2% stop-loss or closes the position" },
          { action: "Kill Switch / Reset", outcome: "Blocks all new paper orders immediately, or restores ₹10,00,000 clean" },
        ]}
      />

      {/* ₹10 Lakh Account KPIs */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
        <MetricCard
          label="Total Paper Equity"
          value={formatMoney(account?.total_equity ?? 1_000_000, { decimals: 2 })}
          delta={account ? formatPercent(account.total_return_pct) : "₹10,00,000 initial"}
          deltaTone={(account?.total_return_pct ?? 0) >= 0 ? "positive" : "negative"}
          icon={Activity}
        />
        <MetricCard
          label="Available Cash"
          value={formatMoney(account?.available_cash ?? 1_000_000, { decimals: 2 })}
          sublabel="INR (Simulated)"
        />
        <MetricCard
          label="Market Value"
          value={formatMoney(account?.market_value ?? 0, { decimals: 2 })}
          sublabel={`${account?.open_positions_count ?? 0} / ${account?.risk_limits.max_open_positions ?? 10} positions`}
        />
        <MetricCard
          label="Realized / Unrealized"
          value={formatMoney((account?.realized_pnl ?? 0) + (account?.unrealized_pnl ?? 0), {
            decimals: 2,
            signed: true,
          })}
          sublabel={`Costs: ${formatMoney(account?.total_trading_costs ?? 0)}`}
        />
        <MetricCard
          label="Ledger Reconciliation"
          value={account?.reconciliation.reconciled ? "RECONCILED" : offline ? "OFFLINE" : "CHECK"}
          deltaTone={account?.reconciliation.reconciled ? "positive" : "warning"}
          sublabel={`${account?.reconciliation.ledger_entries_count ?? 0} ledger entries`}
          icon={CheckCircle2}
        />
      </div>

      {/* Autonomous Background Paper-Trading Worker */}
      {worker && (
        <Card className="border-border bg-card">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <StatusBadge
                label={worker.paused ? "WORKER PAUSED" : worker.running ? "WORKER RUNNING" : "WORKER IDLE"}
                tone={worker.paused ? "warning" : worker.running ? "positive" : "neutral"}
                dot
              />
              <span className="font-medium text-foreground">Autonomous Paper Worker</span>
              <span className="text-muted-foreground num">
                Every {worker.interval_seconds}s · Lock:{" "}
                <strong className="text-foreground uppercase">{worker.last_lock_backend}</strong> ·{" "}
                Cycles: <strong className="text-foreground">{worker.cycles_completed}</strong>
                {worker.recent_cycles[0] && (
                  <>
                    {" "}
                    · Last: {worker.recent_cycles[0].positions_revalued} revalued,{" "}
                    {worker.recent_cycles[0].orders_matched} matched,{" "}
                    {worker.recent_cycles[0].strategy_orders_routed} strategy orders (
                    {worker.recent_cycles[0].duration_ms}ms)
                  </>
                )}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="xs"
                disabled={busy}
                onClick={() => {
                  setBusy(true);
                  quantEdgeApi
                    .triggerPaperWorkerCycle()
                    .then((res) => {
                      setWorker(res.worker);
                      toast.success(
                        `Worker cycle ${res.cycle.cycle_id}: ${res.cycle.orders_matched} matched, ${res.cycle.positions_revalued} revalued`,
                      );
                      return refresh();
                    })
                    .catch((err) => toast.error(err instanceof Error ? err.message : "Worker cycle failed"))
                    .finally(() => setBusy(false));
                }}
              >
                <Play className="size-3" />
                Run Cycle Now
              </Button>
              <Button
                variant="outline"
                size="xs"
                onClick={() => {
                  quantEdgeApi
                    .togglePaperWorker(!worker.paused)
                    .then((next) => {
                      setWorker(next);
                      toast.info(next.paused ? "Background paper worker paused" : "Background paper worker resumed");
                    })
                    .catch((err) => toast.error(err instanceof Error ? err.message : "Toggle failed"));
                }}
              >
                {worker.paused ? "Resume Worker" : "Pause Worker"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Order Ticket + Open Positions */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Card className="border-border bg-card xl:col-span-4">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold">Simulated Paper Order Ticket</CardTitle>
            <CardDescription className="text-xs">
              Routes through pre-trade risk checks, slippage &amp; Indian statutory cost ledger
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmitOrder} className="space-y-3 text-xs">
              {/* 1-Click Quick Auto-Fill Presets */}
              <div className="space-y-1.5">
                <div className="eyebrow">Quick Auto-Fill</div>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    {
                      label: "RELIANCE Starter",
                      instrumentId: "NSE:RELIANCE",
                      side: "BUY" as const,
                      orderType: "MARKET" as const,
                      quantity: 10,
                    },
                    {
                      label: "INFY Swing",
                      instrumentId: "NSE:INFY",
                      side: "BUY" as const,
                      orderType: "MARKET" as const,
                      quantity: 25,
                    },
                    {
                      label: "TCS Dip Limit",
                      instrumentId: "NSE:TCS",
                      side: "BUY" as const,
                      orderType: "LIMIT" as const,
                      quantity: 10,
                      limitOffsetPct: -0.01,
                    },
                    {
                      label: "HDFCBANK Core",
                      instrumentId: "NSE:HDFCBANK",
                      side: "BUY" as const,
                      orderType: "MARKET" as const,
                      quantity: 20,
                    },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => applyTicketPreset(preset)}
                      className="rounded-md border border-border bg-surface-2 px-2 py-1 text-[10px] font-medium text-muted-foreground transition-all hover:border-primary/50 hover:bg-elevated hover:text-foreground active:scale-95"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor="exec-price-feed" className="text-xs">Price Feed</Label>
                <Select
                  value={quoteProvider}
                  onValueChange={(v) =>
                    setQuoteProvider(v as "nse_market_watch" | "yahoo_finance" | "quantedge_sample")
                  }
                >
                  <SelectTrigger id="exec-price-feed" aria-label="Order price feed" className="h-8 bg-surface-2 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="nse_market_watch">Official NSE Snapshot (CSV_IMPORTED)</SelectItem>
                    <SelectItem value="yahoo_finance">Yahoo Finance Live-Delayed (~15m)</SelectItem>
                    <SelectItem value="quantedge_sample">Sample Dataset (SIMULATED)</SelectItem>
                  </SelectContent>
                </Select>
                {quoteMissing && quoteProvider === "nse_market_watch" && (
                  <div className="flex items-center justify-between gap-2 rounded border border-warning/40 bg-warning/10 px-2.5 py-1.5 text-[11px]">
                    <span className="text-warning">
                      Symbol not in uploaded NSE NIFTY 50 CSV snapshot
                    </span>
                    <button
                      type="button"
                      onClick={() => setQuoteProvider("quantedge_sample")}
                      className="shrink-0 font-semibold text-foreground underline hover:text-primary"
                    >
                      Switch to Sample Dataset
                    </button>
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <Label className="text-xs">Instrument (NSE Cash Equity)</Label>
                  {refPrice !== null && (
                    <span className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] text-primary tabular-nums">
                      Ref ₹{refPrice.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  )}
                </div>
                <Select value={instrumentId} onValueChange={setInstrumentId}>
                  <SelectTrigger aria-label="Order instrument" className="h-8 bg-surface-2 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {instrumentOptions.map((s) => (
                      <SelectItem key={s} value={s}>
                        {s}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label className="text-xs">Side</Label>
                  <div className="grid h-8 grid-cols-2 rounded-md border border-border bg-surface-2 p-0.5">
                    {(["BUY", "SELL"] as const).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setSide(s)}
                        className={
                          side === s
                            ? s === "BUY"
                              ? "rounded bg-positive/20 text-[11px] font-semibold text-positive transition-colors"
                              : "rounded bg-negative/20 text-[11px] font-semibold text-negative transition-colors"
                            : "rounded text-[11px] font-medium text-muted-foreground transition-colors hover:text-foreground"
                        }
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Order Type</Label>
                  <Select
                    value={orderType}
                    onValueChange={(v) => {
                      const next = v as "MARKET" | "LIMIT" | "STOP" | "STOP_LIMIT";
                      setOrderType(next);
                      if ((next === "LIMIT" || next === "STOP_LIMIT") && !limitPrice && refPrice) {
                        const factor =
                          next === "STOP_LIMIT"
                            ? side === "BUY"
                              ? 1.025
                              : 0.975
                            : side === "BUY"
                              ? 0.99
                              : 1.01;
                        setLimitPrice(roundTick(refPrice * factor));
                      }
                      if ((next === "STOP" || next === "STOP_LIMIT") && !stopPrice && refPrice) {
                        setStopPrice(roundTick(refPrice * (side === "BUY" ? 1.02 : 0.98)));
                      }
                    }}
                  >
                    <SelectTrigger aria-label="Order type" className="h-8 bg-surface-2 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="MARKET">MARKET (Instant Fill)</SelectItem>
                      <SelectItem value="LIMIT">LIMIT (Price Cap)</SelectItem>
                      <SelectItem value="STOP">STOP (SL-M Trigger)</SelectItem>
                      <SelectItem value="STOP_LIMIT">STOP_LIMIT (SL-L Trigger)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <div className={orderType === "MARKET" ? "col-span-2 space-y-1" : "space-y-1"}>
                    <Label htmlFor="exec-quantity" className="text-xs">Quantity</Label>
                    <Input
                      id="exec-quantity"
                      type="number"
                      min={1}
                      value={quantity}
                      onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
                      className="h-8 bg-surface-2 text-xs num"
                    />
                  </div>
                  {(orderType === "STOP" || orderType === "STOP_LIMIT") && (
                    <div className="space-y-1">
                      <Label htmlFor="exec-stop-price" className="text-xs">Stop Trigger (₹)</Label>
                      <Input
                        id="exec-stop-price"
                        type="number"
                        step="0.05"
                        value={stopPrice}
                        onChange={(e) => setStopPrice(e.target.value)}
                        placeholder={refPrice ? roundTick(refPrice * (side === "BUY" ? 1.02 : 0.98)) : "e.g. 2850"}
                        className="h-8 bg-surface-2 text-xs num"
                        required
                      />
                    </div>
                  )}
                  {(orderType === "LIMIT" || orderType === "STOP_LIMIT") && (
                    <div className={orderType === "STOP_LIMIT" ? "col-span-2 space-y-1" : "space-y-1"}>
                      <Label htmlFor="exec-limit-price" className="text-xs">Limit Price (₹)</Label>
                      <Input
                        id="exec-limit-price"
                        type="number"
                        step="0.05"
                        value={limitPrice}
                        onChange={(e) => setLimitPrice(e.target.value)}
                        placeholder={refPrice ? roundTick(refPrice) : "e.g. 2900"}
                        className="h-8 bg-surface-2 text-xs num"
                        required
                      />
                    </div>
                  )}
                </div>

                {/* Fixed share chips + smart cash-% sizing chips */}
                <div className="flex flex-wrap gap-1">
                  {[10, 25, 50, 100].map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setQuantity(q)}
                      className="inline-flex min-h-6 min-w-8 items-center justify-center rounded border border-border bg-surface-2 px-2 py-0.5 text-[10px] font-medium text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground num"
                    >
                      {q}
                    </button>
                  ))}
                  {effectivePrice &&
                    [2, 5, 10].map((pct) => {
                      const sizedQty = Math.max(1, Math.floor((availableCash * (pct / 100)) / effectivePrice));
                      return (
                        <button
                          key={pct}
                          type="button"
                          title={`Size to ~${pct}% of available cash (${sizedQty} shares)`}
                          onClick={() => setQuantity(sizedQty)}
                          className="inline-flex min-h-6 items-center justify-center rounded border border-primary/30 bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary transition-colors hover:bg-primary/20 num"
                        >
                          {pct}% cash ({sizedQty})
                        </button>
                      );
                    })}
                </div>

                {/* Risk-Based Position Sizer */}
                <div className="space-y-1.5 rounded-md border border-border/60 bg-surface-2/40 p-2">
                  <div className="flex items-center justify-between gap-2 text-[10px]">
                    <span className="font-medium text-muted-foreground">Risk-Based Position Sizer</span>
                    <span className="text-subtle num">
                      Budget: {formatMoney(totalEquity * riskPerTradePct, { decimals: 0 })} ({(riskPerTradePct * 100).toFixed(2)}%)
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div role="group" aria-label="Stop loss percentage" className="flex items-center gap-1">
                      {[1, 2, 3, 5].map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          aria-pressed={riskStopPct === pct}
                          onClick={() => setRiskStopPct(pct)}
                          className={
                            riskStopPct === pct
                              ? "rounded border border-primary/60 bg-primary/20 px-2 py-0.5 text-[10px] font-semibold text-primary num"
                              : "rounded border border-border bg-surface-2 px-2 py-0.5 text-[10px] font-medium text-muted-foreground hover:text-foreground num"
                          }
                        >
                          {pct}% SL
                        </button>
                      ))}
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      onClick={handleSizeByRisk}
                      disabled={!effectivePrice}
                    >
                      Auto-Size ({(riskPerTradePct * 100).toFixed(2)}% Risk)
                    </Button>
                  </div>
                </div>

                {(orderType === "STOP" || orderType === "STOP_LIMIT") && refPrice !== null && (
                  <div className="flex flex-wrap gap-1">
                    {[
                      { label: "-2% SL", factor: 0.98 },
                      { label: "-3% SL", factor: 0.97 },
                      { label: "+2% Breakout", factor: 1.02 },
                    ].map((chip) => (
                      <button
                        key={chip.label}
                        type="button"
                        onClick={() => {
                          setStopPrice(roundTick(refPrice * chip.factor));
                          if (orderType === "STOP_LIMIT") {
                            const limFactor = chip.factor < 1 ? chip.factor - 0.005 : chip.factor + 0.005;
                            setLimitPrice(roundTick(refPrice * limFactor));
                          }
                        }}
                        className="rounded border border-border bg-surface-2 px-2 py-0.5 text-[10px] font-medium text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground num"
                      >
                        {chip.label} (₹{roundTick(refPrice * chip.factor)})
                      </button>
                    ))}
                  </div>
                )}

                {orderType === "LIMIT" && refPrice !== null && (
                  <div className="flex flex-wrap gap-1">
                    {[
                      { label: "-1% Dip", factor: 0.99 },
                      { label: "At Ref", factor: 1.0 },
                      { label: "+1%", factor: 1.01 },
                    ].map((chip) => (
                      <button
                        key={chip.label}
                        type="button"
                        onClick={() => setLimitPrice(roundTick(refPrice * chip.factor))}
                        className="rounded border border-border bg-surface-2 px-2 py-0.5 text-[10px] font-medium text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground num"
                      >
                        {chip.label} (₹{roundTick(refPrice * chip.factor)})
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {estimatedOrderValue !== null && (
                <div className="space-y-1.5 rounded-md border border-border/60 bg-surface-2/60 p-2.5 text-[11px]">
                  <div className="flex items-center justify-between">
                    <span className="text-subtle">Estimated Order Value</span>
                    <span className="font-semibold text-foreground num">
                      {formatMoney(activePreview?.order_notional_inr ?? estimatedOrderValue, { decimals: 2 })}
                      {equityPct !== null && (
                        <span className="ml-1.5 font-normal text-muted-foreground">
                          ({equityPct.toFixed(1)}% of equity)
                        </span>
                      )}
                    </span>
                  </div>
                  {activePreview && (
                    <>
                      <div className="flex items-center justify-between text-[10px] text-muted-foreground num">
                        <span>Statutory Costs (Brk + STT + GST + Stamp)</span>
                        <span className="text-foreground">
                          {formatMoney(activePreview.cost_breakdown.total, { decimals: 2 })}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-muted-foreground num">
                        <span>Projected Exposure</span>
                        <span className="text-foreground">
                          {(activePreview.projected_exposure_pct * 100).toFixed(1)}%
                        </span>
                      </div>
                      <div className="flex items-center justify-between border-t border-border/50 pt-1.5">
                        <span className="text-[10px] text-subtle">Pre-Trade Risk Check</span>
                        <StatusBadge
                          label={activePreview.approved ? "PASS" : "BLOCKED"}
                          tone={activePreview.approved ? "positive" : "negative"}
                          dot
                        />
                      </div>
                      {!activePreview.approved && activePreview.rejection_reason && (
                        <p className="text-[10px] leading-snug text-negative">
                          {activePreview.rejection_reason}
                        </p>
                      )}
                    </>
                  )}
                </div>
              )}

              <Button type="submit" size="sm" className="w-full" disabled={busy || offline}>
                Review &amp; Submit {side} Order
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="border-border bg-card xl:col-span-8">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Live Paper Positions &amp; Orders</CardTitle>
            <CardDescription className="text-xs">
              Backed by PostgreSQL / SQLite transactional accounting ledger
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 overflow-x-auto text-xs">
            <div>
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="eyebrow">Open Positions ({positions.length})</div>
                <Link href="/positions" className="text-[11px] font-medium text-primary hover:underline">
                  All Positions →
                </Link>
              </div>
              {positions.length === 0 ? (
                <p className="rounded border border-dashed border-border p-3 text-subtle">
                  No open paper positions yet. Submit a simulated BUY order to test the ledger.
                </p>
              ) : (
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-border text-[10px] text-subtle uppercase">
                      <th className="py-1.5">Instrument</th>
                      <th className="py-1.5 text-right">Qty</th>
                      <th className="py-1.5 text-right">Avg Entry</th>
                      <th className="py-1.5 text-right">Last Price</th>
                      <th className="py-1.5 text-right">Unrealized P&amp;L</th>
                      <th className="py-1.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {positions.map((p) => {
                      const sym = String(p.instrument_id);
                      const qty = Number(p.quantity);
                      const lp = Number(p.last_price);
                      return (
                        <tr key={String(p.id)} className="transition-colors duration-150 hover:bg-surface-2/70">
                          <td className="py-2 font-semibold text-foreground">
                            <Link
                              href={`/markets?symbol=${encodeURIComponent(sym)}`}
                              className="transition-colors hover:text-primary hover:underline"
                            >
                              {sym}
                            </Link>
                          </td>
                          <td className="py-2 text-right num">{String(p.quantity)}</td>
                          <td className="py-2 text-right num">{formatMoney(Number(p.avg_entry_price))}</td>
                          <td className="py-2 text-right num">{formatMoney(lp)}</td>
                          <td
                            className={`py-2 text-right font-semibold num ${
                              Number(p.unrealized_pnl) >= 0 ? "text-positive" : "text-negative"
                            }`}
                          >
                            {formatMoney(Number(p.unrealized_pnl), { signed: true })}
                          </td>
                          <td className="py-2 text-right">
                            <div className="inline-flex items-center gap-1">
                              <Button
                                type="button"
                                variant="outline"
                                size="xs"
                                disabled={busy || offline}
                                onClick={() => {
                                  setInstrumentId(sym);
                                  setSide("SELL");
                                  setOrderType("STOP");
                                  setQuantity(qty);
                                  setLimitPrice("");
                                  setStopPrice(roundTick(lp * 0.98));
                                  toast.info(`Prefilled -2% Stop-Loss for ${sym}`);
                                }}
                              >
                                Set SL
                              </Button>
                              <Button
                                type="button"
                                variant="destructive"
                                size="xs"
                                disabled={busy || offline}
                                onClick={() => {
                                  setInstrumentId(sym);
                                  setSide("SELL");
                                  setOrderType("MARKET");
                                  setQuantity(qty);
                                  setLimitPrice("");
                                  setStopPrice("");
                                  setConfirmOrderOpen(true);
                                }}
                              >
                                Exit
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            <div>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="eyebrow">Recent Simulated Orders ({orders.length})</div>
                  <Link href="/orders" className="text-[11px] font-medium text-primary hover:underline">
                    Full Blotter →
                  </Link>
                </div>
                {orders.some((o) => o.status === "OPEN" || o.status === "PARTIALLY_FILLED") && (
                  <Button
                    type="button"
                    variant="destructive"
                    size="xs"
                    disabled={busy || offline}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        const res = await quantEdgeApi.cancelAllPaperOrders();
                        toast.warning(`Emergency Cancel-All: cancelled ${res.cancelled_count} open order(s)`);
                        await refresh();
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : "Failed to cancel open orders");
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    Cancel All Open
                  </Button>
                )}
              </div>
              {orders.length === 0 ? (
                <p className="rounded border border-dashed border-border p-3 text-subtle">
                  No orders recorded in this account yet.
                </p>
              ) : (
                <table className="w-full text-left">
                  <thead>
                    <tr className="border-b border-border text-[10px] text-subtle uppercase">
                      <th className="py-1.5">Order ID</th>
                      <th className="py-1.5">Symbol</th>
                      <th className="py-1.5">Side / Type</th>
                      <th className="py-1.5 text-right">Filled / Qty</th>
                      <th className="py-1.5 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {orders.slice(0, 10).map((o) => (
                      <tr key={String(o.id)}>
                        <td className="py-1.5 font-mono text-[11px]">{String(o.id)}</td>
                        <td className="py-1.5 font-medium text-foreground">{String(o.instrument_id)}</td>
                        <td className="py-1.5 text-muted-foreground">
                          {String(o.side)} · {String(o.order_type)}
                        </td>
                        <td className="py-1.5 text-right num">
                          {String(o.filled_quantity)} / {String(o.quantity)}
                        </td>
                        <td className="py-1.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <StatusBadge
                              label={String(o.status)}
                              tone={
                                o.status === "FILLED"
                                  ? "positive"
                                  : o.status === "REJECTED"
                                    ? "negative"
                                    : "warning"
                              }
                            />
                            {(o.status === "OPEN" || o.status === "PARTIALLY_FILLED") && (
                              <Button
                                variant="ghost"
                                size="xs"
                                onClick={async () => {
                                  try {
                                    await quantEdgeApi.cancelPaperOrder(String(o.id));
                                    toast.info(`Cancelled ${String(o.id)}`);
                                    await refresh();
                                  } catch {
                                    toast.error("Failed to cancel order");
                                  }
                                }}
                              >
                                Cancel
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Live Strategy Auto-Pilot Card */}
      <Card className="border-border bg-card">
        <CardHeader className="flex flex-col gap-2 pb-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-sm font-semibold">
              Strategy Auto-Pilot (Systematic Execution)
            </CardTitle>
            <CardDescription className="text-xs">
              {strategies.filter((s) => s.lifecycle_status === "paper_trading").length} active in paper trading ·{" "}
              {strategies.filter((s) => s.lifecycle_status === "approved" || s.lifecycle_status === "paused").length} ready to deploy
            </CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={runStrategyCycle} disabled={busy || offline}>
            <Play className="size-3.5" />
            Run Signal Cycle
          </Button>
        </CardHeader>
        <CardContent className="overflow-x-auto text-xs">
          {strategies.length === 0 ? (
            <p className="rounded border border-dashed border-border p-3 text-subtle">
              No strategies found in this workspace yet. Create or clone a template in Strategy Library or Marketplace.
            </p>
          ) : (
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-border text-[10px] text-subtle uppercase">
                  <th className="py-1.5">Strategy</th>
                  <th className="py-1.5">Category</th>
                  <th className="py-1.5">Universe / TF</th>
                  <th className="py-1.5 text-right">Last Return / Sharpe</th>
                  <th className="py-1.5 text-right">Status</th>
                  <th className="py-1.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {strategies.map((stg) => {
                  const status = stg.lifecycle_status;
                  const btRet = stg.last_backtest_metrics?.total_return;
                  const btSharpe = stg.last_backtest_metrics?.sharpe_ratio;
                  return (
                    <tr key={stg.id}>
                      <td className="py-2 font-semibold text-foreground">{stg.name}</td>
                      <td className="py-2 text-muted-foreground">{stg.category}</td>
                      <td className="py-2 font-mono text-[11px] text-muted-foreground">
                        {stg.universe.slice(0, 2).join(", ")}
                        {stg.universe.length > 2 ? ` +${stg.universe.length - 2}` : ""} · {stg.timeframe}
                      </td>
                      <td className="py-2 text-right num">
                        {typeof btRet === "number" ? (
                          <span className={btRet >= 0 ? "text-positive" : "text-negative"}>
                            {formatPercent(btRet)}
                            {typeof btSharpe === "number" ? ` · ${btSharpe.toFixed(2)}` : ""}
                          </span>
                        ) : (
                          <span className="text-subtle">—</span>
                        )}
                      </td>
                      <td className="py-2 text-right">
                        <StatusBadge
                          label={status.replaceAll("_", " ").toUpperCase()}
                          tone={
                            status === "paper_trading"
                              ? "positive"
                              : status === "approved" || status === "backtested"
                                ? "info"
                                : status === "paused"
                                  ? "warning"
                                  : "neutral"
                          }
                          dot={status === "paper_trading"}
                        />
                      </td>
                      <td className="py-2 text-right">
                        {status === "paper_trading" ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            disabled={busy || offline}
                            onClick={() => void handleLifecycleChange(stg, "paused")}
                          >
                            <Pause className="size-3" />
                            Pause
                          </Button>
                        ) : status === "approved" || status === "paused" ? (
                          <Button
                            type="button"
                            size="xs"
                            disabled={busy || offline}
                            onClick={() => void handleLifecycleChange(stg, "paper_trading")}
                          >
                            <Play className="size-3" />
                            Deploy to Paper
                          </Button>
                        ) : status === "backtested" ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            disabled={busy || offline}
                            onClick={() => void handleLifecycleChange(stg, "approved")}
                          >
                            Approve
                          </Button>
                        ) : (
                          <Button type="button" variant="ghost" size="xs" asChild>
                            <Link href={`/backtesting?strategy=${encodeURIComponent(stg.strategy_key || stg.id)}`}>
                              Backtest →
                            </Link>
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      {/* Execution Algos Simulator (TWAP / VWAP / ICEBERG) */}
      <Card className="border-border bg-card">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <CardTitle className="text-sm font-semibold">
                Execution Algos Simulator (TWAP / VWAP / ICEBERG)
              </CardTitle>
              <CardDescription className="text-xs">
                Slice parent orders for <strong>{instrumentId} ({side})</strong> using NSE U-curve volume weighting or iceberg leaves to estimate market-impact savings.
              </CardDescription>
            </div>
            <StatusBadge label="Paper Execution Algos" tone="info" dot />
          </div>
        </CardHeader>
        <CardContent className="space-y-4 text-xs">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <div className="space-y-1">
              <div className="eyebrow">Algorithm Style</div>
              <div
                role="group"
                aria-label="Execution algorithm style"
                className="inline-flex min-h-9 flex-wrap items-center gap-1 rounded-lg bg-surface-2 p-1"
              >
                {(["TWAP", "VWAP", "ICEBERG"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={algoType === t}
                    onClick={() => setAlgoType(t)}
                    className={`inline-flex h-7 shrink-0 items-center rounded-md px-3 text-xs font-medium transition-colors ${
                      algoType === t
                        ? "bg-surface text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-end gap-2">
              <div className="w-24 space-y-1">
                <Label htmlFor="algo-total-qty" className="text-[11px] text-muted-foreground">Total Qty</Label>
                <Input id="algo-total-qty" type="number" min={2} value={algoQty} onChange={(e) => setAlgoQty(e.target.value)} className="h-8 bg-surface-2 text-xs num" />
              </div>
              <div className="w-20 space-y-1">
                <Label htmlFor="algo-slices" className="text-[11px] text-muted-foreground">Slices</Label>
                <Input id="algo-slices" type="number" min={2} max={12} value={algoSlices} onChange={(e) => setAlgoSlices(e.target.value)} className="h-8 bg-surface-2 text-xs num" />
              </div>
              <div className="w-24 space-y-1">
                <Label htmlFor="algo-duration" className="text-[11px] text-muted-foreground">Duration (m)</Label>
                <Input id="algo-duration" type="number" min={1} max={375} value={algoDuration} onChange={(e) => setAlgoDuration(e.target.value)} className="h-8 bg-surface-2 text-xs num" />
              </div>
              <Button type="button" variant="outline" size="sm" disabled={algoBusy || offline} onClick={() => void handlePlanAlgo()}>
                Preview Slice Schedule
              </Button>
              <Button type="button" size="sm" disabled={algoBusy || offline} onClick={() => void handleExecuteAlgo()}>
                Execute Simulated Algo
              </Button>
            </div>
          </div>

          {algoPlan && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 num">
                <div className="rounded border border-border/60 bg-surface-2/40 p-2.5">
                  <div className="text-[10px] text-subtle uppercase">Total Notional</div>
                  <div className="mt-0.5 font-semibold text-foreground">{formatMoney(algoPlan.total_notional_inr, { decimals: 0 })}</div>
                </div>
                <div className="rounded border border-border/60 bg-surface-2/40 p-2.5">
                  <div className="text-[10px] text-subtle uppercase">Naive Sweep Impact</div>
                  <div className="mt-0.5 font-semibold text-warning">{algoPlan.naive_slippage_bps.toFixed(2)} bps</div>
                </div>
                <div className="rounded border border-border/60 bg-surface-2/40 p-2.5">
                  <div className="text-[10px] text-subtle uppercase">Sliced Impact ({algoPlan.algo_type})</div>
                  <div className="mt-0.5 font-semibold text-foreground">{algoPlan.sliced_slippage_bps.toFixed(2)} bps</div>
                </div>
                <div className="rounded border border-border/60 bg-surface-2/40 p-2.5">
                  <div className="text-[10px] text-subtle uppercase">Est. Savings</div>
                  <div className="mt-0.5 font-semibold text-positive">
                    {algoPlan.estimated_savings_bps.toFixed(2)} bps ({formatMoney(algoPlan.estimated_savings_inr, { decimals: 0 })})
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-left">
                  <thead className="bg-surface-2 text-[10px] font-semibold text-subtle uppercase">
                    <tr>
                      <th className="px-3 py-1.5">Slice</th>
                      <th className="px-3 py-1.5 text-right">Offset (min)</th>
                      <th className="px-3 py-1.5 text-right">Quantity</th>
                      <th className="px-3 py-1.5 text-right">Weight %</th>
                      <th className="px-3 py-1.5 text-right">Est. Notional</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50 num">
                    {algoPlan.schedule.map((s) => (
                      <tr key={s.slice_no}>
                        <td className="px-3 py-1.5 font-mono text-muted-foreground">#{s.slice_no}</td>
                        <td className="px-3 py-1.5 text-right text-muted-foreground">+{s.offset_minutes}m</td>
                        <td className="px-3 py-1.5 text-right font-semibold text-foreground">{s.quantity}</td>
                        <td className="px-3 py-1.5 text-right text-primary">{s.weight_pct.toFixed(1)}%</td>
                        <td className="px-3 py-1.5 text-right text-foreground">{formatMoney(s.notional_inr, { decimals: 0 })}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
