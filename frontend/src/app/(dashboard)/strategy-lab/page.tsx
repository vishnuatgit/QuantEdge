"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { AlertTriangle, ArrowDown, ArrowUp, CheckCircle2, Code2, FlaskConical, Plus, RotateCcw, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/layout/page-header";
import { useQuantEdge } from "@/components/providers/quantedge-store";
import { ActionClarityBar, ActionHint } from "@/components/shared/action-clarity";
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
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { quantEdgeApi } from "@/lib/api-client";
import type {
  ComparisonOperator,
  Condition,
  IndicatorKey,
  LogicalOperator,
  PositionSizingMethod,
  SignalAction,
  Timeframe,
} from "@/types";

const INDICATORS: { key: IndicatorKey; label: string; hasPeriod: boolean; defaultPeriod?: number }[] = [
  { key: "PRICE", label: "Close Price", hasPeriod: false },
  { key: "RSI", label: "RSI", hasPeriod: true, defaultPeriod: 14 },
  { key: "SMA", label: "SMA", hasPeriod: true, defaultPeriod: 50 },
  { key: "EMA", label: "EMA", hasPeriod: true, defaultPeriod: 20 },
  { key: "MACD", label: "MACD Line", hasPeriod: false },
  { key: "MACD_SIGNAL", label: "MACD Signal", hasPeriod: false },
  { key: "BB_UPPER", label: "Bollinger Upper", hasPeriod: true, defaultPeriod: 20 },
  { key: "BB_LOWER", label: "Bollinger Lower", hasPeriod: true, defaultPeriod: 20 },
  { key: "ATR", label: "ATR", hasPeriod: true, defaultPeriod: 14 },
  { key: "ADX", label: "ADX", hasPeriod: true, defaultPeriod: 14 },
  { key: "VWAP", label: "VWAP", hasPeriod: false },
  { key: "VOLUME", label: "Volume", hasPeriod: false },
];

const OPERATORS: { key: ComparisonOperator; label: string; sym: string }[] = [
  { key: "lt", label: "is less than (<)", sym: "<" },
  { key: "lte", label: "is at most (≤)", sym: "≤" },
  { key: "gt", label: "is greater than (>)", sym: ">" },
  { key: "gte", label: "is at least (≥)", sym: "≥" },
  { key: "crosses_above", label: "crosses above", sym: "CROSSES ABOVE" },
  { key: "crosses_below", label: "crosses below", sym: "CROSSES BELOW" },
];

const DEFAULT_ENTRY: Condition[] = [
  {
    id: "ent-1",
    join: "AND",
    left: { indicator: "RSI", period: 14 },
    operator: "lt",
    right: { kind: "value", value: 30 },
  },
  {
    id: "ent-2",
    join: "AND",
    left: { indicator: "PRICE" },
    operator: "gt",
    right: { kind: "indicator", indicator: "SMA", period: 50 },
  },
];

const DEFAULT_EXIT: Condition[] = [
  {
    id: "ext-1",
    join: "OR",
    left: { indicator: "RSI", period: 14 },
    operator: "gt",
    right: { kind: "value", value: 65 },
  },
  {
    id: "ext-2",
    join: "OR",
    left: { indicator: "PRICE" },
    operator: "crosses_below",
    right: { kind: "indicator", indicator: "EMA", period: 20 },
  },
];

const strategySchema = z.object({
  name: z.string().min(3, "Strategy name must be at least 3 characters"),
  description: z.string().min(8, "Add a brief strategy hypothesis"),
  universe: z.string().min(2, "Specify an asset universe"),
  timeframe: z.enum(["1m", "5m", "15m", "1H", "4H", "1D", "1W"]),
  category: z.enum([
    "Momentum",
    "Mean Reversion",
    "Trend Following",
    "Volatility",
    "Statistical Arbitrage",
    "Rotation",
  ]),
  sizingMethod: z.enum(["percent_equity", "fixed_quantity", "volatility_target", "kelly_fraction"]),
  sizingValue: z.number().min(1).max(100),
  stopLossPct: z.number().min(0.5).max(50),
  takeProfitPct: z.number().min(1).max(200),
  maxOpenPositions: z.number().min(1).max(50),
  maxDailyLossPct: z.number().min(0.5).max(25),
});

type StrategyFormValues = z.infer<typeof strategySchema>;

function formatConditionText(c: Condition): string {
  const leftLabel = c.left.period ? `${c.left.indicator}(${c.left.period})` : c.left.indicator;
  const op = OPERATORS.find((o) => o.key === c.operator)?.sym ?? c.operator;
  const rightLabel =
    c.right.kind === "value"
      ? String(c.right.value)
      : c.right.period
        ? `${c.right.indicator}(${c.right.period})`
        : c.right.indicator;
  return `${leftLabel} ${op} ${rightLabel}`;
}

function ConditionBuilder({
  title,
  action,
  onActionChange,
  conditions,
  onChange,
  actionOptions,
}: {
  title: string;
  action: SignalAction;
  onActionChange: (a: SignalAction) => void;
  conditions: Condition[];
  onChange: (next: Condition[]) => void;
  actionOptions: { value: SignalAction; label: string }[];
}) {
  const updateRow = (id: string, updater: (c: Condition) => Condition) => {
    onChange(conditions.map((c) => (c.id === id ? updater(c) : c)));
  };

  const addRow = () => {
    onChange([
      ...conditions,
      {
        id: `cond-${Date.now()}`,
        join: "AND",
        left: { indicator: "PRICE" },
        operator: "gt",
        right: { kind: "indicator", indicator: "SMA", period: 20 },
      },
    ]);
  };

  const removeRow = (id: string) => {
    if (conditions.length <= 1) return;
    onChange(conditions.filter((c) => c.id !== id));
  };

  const moveRow = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= conditions.length) return;
    const next = [...conditions];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    onChange(next);
  };

  return (
    <Card className="border-border bg-card">
      <CardHeader className="flex flex-row items-center justify-between pb-3">
        <div>
          <CardTitle className="text-sm font-semibold">{title}</CardTitle>
          <CardDescription className="text-xs">
            Visual rule blocks · keyboard-accessible ordering &amp; AND/OR logic
          </CardDescription>
        </div>
        <Button type="button" variant="outline" size="xs" onClick={addRow}>
          <Plus className="size-3" />
          Add Condition
        </Button>
      </CardHeader>
      <CardContent className="space-y-2.5">
        {conditions.map((cond, idx) => {
          const leftMeta = INDICATORS.find((i) => i.key === cond.left.indicator);
          const rightOp = cond.right;
          const rightIndMeta =
            rightOp.kind === "indicator"
              ? INDICATORS.find((i) => i.key === rightOp.indicator)
              : undefined;
          return (
            <div
              key={cond.id}
              className="flex flex-wrap items-center gap-2 rounded-md border border-border/80 bg-surface-2/60 p-2.5 text-xs"
            >
              {idx === 0 ? (
                <span className="inline-flex h-7 w-14 items-center justify-center rounded bg-primary/15 font-mono text-[11px] font-semibold text-primary">
                  IF
                </span>
              ) : (
                <Select
                  value={cond.join}
                  onValueChange={(v) =>
                    updateRow(cond.id, (c) => ({ ...c, join: v as LogicalOperator }))
                  }
                >
                  <SelectTrigger
                  aria-label={`${title} condition ${idx + 1} logical operator`}
                  className="h-7 w-16 border-border bg-surface font-mono text-[11px] font-semibold text-info"
                >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="AND">AND</SelectItem>
                    <SelectItem value="OR">OR</SelectItem>
                  </SelectContent>
                </Select>
              )}

              {/* Left indicator */}
              <Select
                value={cond.left.indicator}
                onValueChange={(v) => {
                  const meta = INDICATORS.find((i) => i.key === v);
                  updateRow(cond.id, (c) => ({
                    ...c,
                    left: { indicator: v as IndicatorKey, period: meta?.defaultPeriod },
                  }));
                }}
              >
                <SelectTrigger
                  aria-label={`${title} condition ${idx + 1} left indicator`}
                  className="h-7 w-36 border-border bg-surface text-xs"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {INDICATORS.map((ind) => (
                    <SelectItem key={ind.key} value={ind.key}>
                      {ind.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {leftMeta?.hasPeriod && (
                <Input
                  type="number"
                  min={2}
                  max={250}
                  value={cond.left.period ?? 14}
                  onChange={(e) =>
                    updateRow(cond.id, (c) => ({
                      ...c,
                      left: { ...c.left, period: Number(e.target.value) || 14 },
                    }))
                  }
                  className="h-7 w-16 border-border bg-surface text-xs num"
                  aria-label={`${title} condition ${idx + 1} left period`}
                  title="Period"
                />
              )}

              {/* Operator */}
              <Select
                value={cond.operator}
                onValueChange={(v) =>
                  updateRow(cond.id, (c) => ({ ...c, operator: v as ComparisonOperator }))
                }
              >
                <SelectTrigger
                  aria-label={`${title} condition ${idx + 1} comparison operator`}
                  className="h-7 w-36 border-border bg-surface text-xs"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {OPERATORS.map((op) => (
                    <SelectItem key={op.key} value={op.key}>
                      {op.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {/* Right operand kind */}
              <Select
                value={cond.right.kind}
                onValueChange={(v) =>
                  updateRow(cond.id, (c) => ({
                    ...c,
                    right:
                      v === "value"
                        ? { kind: "value", value: 30 }
                        : { kind: "indicator", indicator: "SMA", period: 50 },
                  }))
                }
              >
                <SelectTrigger
                  aria-label={`${title} condition ${idx + 1} right operand type`}
                  className="h-7 w-24 border-border bg-surface text-xs"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="value">Value</SelectItem>
                  <SelectItem value="indicator">Indicator</SelectItem>
                </SelectContent>
              </Select>

              {cond.right.kind === "value" ? (
                <Input
                  type="number"
                  aria-label={`${title} condition ${idx + 1} threshold value`}
                  value={cond.right.value}
                  onChange={(e) =>
                    updateRow(cond.id, (c) => ({
                      ...c,
                      right: { kind: "value", value: Number(e.target.value) || 0 },
                    }))
                  }
                  className="h-7 w-20 border-border bg-surface text-xs num"
                />
              ) : (
                <>
                  <Select
                    value={cond.right.indicator}
                    onValueChange={(v) => {
                      const meta = INDICATORS.find((i) => i.key === v);
                      updateRow(cond.id, (c) => ({
                        ...c,
                        right: {
                          kind: "indicator",
                          indicator: v as IndicatorKey,
                          period: meta?.defaultPeriod,
                        },
                      }));
                    }}
                  >
                    <SelectTrigger
                      aria-label={`${title} condition ${idx + 1} right indicator`}
                      className="h-7 w-36 border-border bg-surface text-xs"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {INDICATORS.map((ind) => (
                        <SelectItem key={ind.key} value={ind.key}>
                          {ind.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {rightIndMeta?.hasPeriod && (
                    <Input
                      type="number"
                      min={2}
                      max={250}
                      aria-label={`${title} condition ${idx + 1} right period`}
                      value={cond.right.period ?? 50}
                      onChange={(e) =>
                        updateRow(cond.id, (c) =>
                          c.right.kind === "indicator"
                            ? {
                                ...c,
                                right: { ...c.right, period: Number(e.target.value) || 50 },
                              }
                            : c,
                        )
                      }
                      className="h-7 w-16 border-border bg-surface text-xs num"
                    />
                  )}
                </>
              )}

              <div className="ml-auto flex items-center gap-0.5">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => moveRow(idx, -1)}
                  disabled={idx === 0}
                  className="text-subtle hover:text-foreground"
                  aria-label={`Move condition ${idx + 1} up`}
                >
                  <ArrowUp className="size-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => moveRow(idx, 1)}
                  disabled={idx === conditions.length - 1}
                  className="text-subtle hover:text-foreground"
                  aria-label={`Move condition ${idx + 1} down`}
                >
                  <ArrowDown className="size-3.5" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => removeRow(cond.id)}
                  disabled={conditions.length <= 1}
                  className="text-subtle hover:text-negative"
                  aria-label={`Remove condition ${idx + 1}`}
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
            </div>
          );
        })}

        {/* THEN block */}
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-primary/30 bg-primary/8 px-3 py-2 text-xs">
          <span className="font-mono text-[11px] font-semibold text-primary">THEN</span>
          <span className="text-muted-foreground">Generate</span>
          <Select value={action} onValueChange={(v) => onActionChange(v as SignalAction)}>
            <SelectTrigger
              aria-label={`${title} generated signal action`}
              className="h-7 w-40 border-primary/40 bg-surface font-mono text-xs font-semibold text-foreground"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {actionOptions.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <span className="text-muted-foreground">Signal</span>
        </div>
      </CardContent>
    </Card>
  );
}

export default function StrategyLabPage() {
  const router = useRouter();
  const { activeWorkspace, experienceMode } = useQuantEdge();

  const [entryConditions, setEntryConditions] = React.useState<Condition[]>(DEFAULT_ENTRY);
  const [exitConditions, setExitConditions] = React.useState<Condition[]>(DEFAULT_EXIT);
  const [entryAction, setEntryAction] = React.useState<SignalAction>("BUY");
  const [exitAction, setExitAction] = React.useState<SignalAction>("EXIT_LONG");
  const [trailingStop, setTrailingStop] = React.useState(true);

  const form = useForm<StrategyFormValues>({
    resolver: zodResolver(strategySchema),
    defaultValues: {
      name: "RSI Trend Pullback v1",
      description:
        "Enters long on oversold RSI pullbacks while price remains in a medium-term uptrend above the 50-day moving average.",
      universe: "NIFTY 50 Equities",
      timeframe: "1D",
      category: "Mean Reversion",
      sizingMethod: "percent_equity",
      sizingValue: 10,
      stopLossPct: 4.5,
      takeProfitPct: 12,
      maxOpenPositions: 6,
      maxDailyLossPct: 2.5,
    },
  });

  const watched = useWatch({ control: form.control });

  const onSubmit = async (values: StrategyFormValues) => {
    try {
      const created = await quantEdgeApi.createStrategy({
        name: values.name,
        strategy_key: "visual_custom",
        category: values.category,
        description: values.description,
        exchange: "NSE",
        universe: ["NSE:RELIANCE", "NSE:HDFCBANK", "NSE:INFY"],
        timeframe: values.timeframe.toLowerCase(),
        parameters: {
          sizing_method: values.sizingMethod,
          sizing_value: values.sizingValue,
          trailing_stop: trailingStop,
          entry_action: entryAction,
          exit_action: exitAction,
        },
        entry_rules: entryConditions,
        exit_rules: exitConditions,
        stop_loss_pct: Math.max(0.005, Math.min(0.45, values.stopLossPct / 100)),
        take_profit_pct: Math.max(0.01, Math.min(1.9, values.takeProfitPct / 100)),
        risk_per_trade_pct: Math.max(0.001, Math.min(0.1, values.maxDailyLossPct / 100)),
        max_positions: values.maxOpenPositions,
      });
      toast.success(`Saved "${created.name}" to ${activeWorkspace.name} (FastAPI backend)`);
      router.push("/strategies");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save strategy (check role permissions)");
    }
  };

  const resetBuilder = () => {
    form.reset();
    setEntryConditions(DEFAULT_ENTRY);
    setExitConditions(DEFAULT_EXIT);
    setEntryAction("BUY");
    setExitAction("EXIT_LONG");
    setTrailingStop(true);
    toast.info("Strategy Lab reset to default template");
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Strategy Lab"
        description="Design systematic entry/exit rules, position sizing and risk guardrails using the visual condition builder."
        badge={<StatusBadge label="Backend-Persisted Visual Builder" tone="brand" dot />}
        actions={
          <>
            <ActionHint tip="Restores the default RSI mean-reversion rule template in the editor (does not delete saved strategies).">
              <Button variant="outline" size="sm" onClick={resetBuilder}>
                <RotateCcw className="size-3.5" />
                Reset
              </Button>
            </ActionHint>
            <ActionHint tip="Persists this rule set to your workspace Strategy Library (/strategies) so you can backtest or paper-deploy it.">
              <Button size="sm" onClick={form.handleSubmit(onSubmit)}>
                <Save className="size-3.5" />
                Save to Library
              </Button>
            </ActionHint>
          </>
        }
      />

      <ActionClarityBar
        dataLabel="Visual No-Code Builder · Workspace-Persisted"
        dataTone="brand"
        items={[
          { action: "Add / Edit Rule", outcome: "Updates entry/exit logic and plain-English preview live" },
          { action: "Save to Library", outcome: "Persists to /strategies ready for Backtesting & Paper Deployment" },
        ]}
      />

      {/* Guided 5-Step Progress Indicator */}
      <ol
        aria-label="Strategy build workflow"
        className="grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-5"
      >
        {[
          { step: 1, label: "Details", ok: Boolean(watched.name && watched.name.length >= 3) },
          { step: 2, label: "Entry Rules", ok: entryConditions.length > 0 },
          { step: 3, label: "Exit Rules", ok: exitConditions.length > 0 },
          { step: 4, label: "Risk & Sizing", ok: (watched.stopLossPct ?? 0) > 0 && (watched.takeProfitPct ?? 0) > (watched.stopLossPct ?? 0) },
          { step: 5, label: "Save & Backtest", ok: true },
        ].map((item) => (
          <li
            key={item.step}
            className="flex items-center gap-2 rounded-md border border-border/70 bg-surface/70 px-2.5 py-2"
          >
            <span
              className={
                item.ok
                  ? "flex size-5 shrink-0 items-center justify-center rounded-full bg-positive/15 font-mono text-[10px] font-semibold text-positive"
                  : "flex size-5 shrink-0 items-center justify-center rounded-full bg-warning/15 font-mono text-[10px] font-semibold text-warning"
              }
            >
              {item.step}
            </span>
            <span className="truncate font-medium text-foreground">{item.label}</span>
          </li>
        ))}
      </ol>

      {/* Live Rule Validation Feedback */}
      {(watched.takeProfitPct ?? 0) <= (watched.stopLossPct ?? 0) ? (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3.5 py-2.5 text-xs text-warning"
        >
          <AlertTriangle className="size-4 shrink-0" />
          <span>
            Risk/reward check: Take Profit ({watched.takeProfitPct}%) is less than or equal to Stop
            Loss ({watched.stopLossPct}%). Consider widening your target or tightening your stop.
          </span>
        </div>
      ) : (
        <div className="flex items-center gap-2 rounded-lg border border-positive/30 bg-positive/8 px-3.5 py-2 text-xs text-positive">
          <CheckCircle2 className="size-4 shrink-0" />
          <span>
            Rule validation passed · R:R ratio{" "}
            <strong className="num">
              {((watched.takeProfitPct ?? 1) / Math.max(watched.stopLossPct ?? 1, 0.1)).toFixed(2)}:1
            </strong>{" "}
            · Ready to save &amp; backtest.
          </span>
        </div>
      )}

      {/* Plain-English Live Strategy Summary (Hick's Law — instant clarity for beginners & quants) */}
      <div className="rounded-xl border border-primary/30 bg-primary/8 px-4 py-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-primary">
            Plain-English Strategy Translation ({experienceMode === "visual" ? "Beginner Guided View" : "Live Rule Spec"})
          </span>
          <span className="font-mono text-[10px] text-subtle">
            Zero Look-Ahead · Executed at Next Bar Open
          </span>
        </div>
        <p className="mt-1.5 leading-relaxed text-foreground/95">
          <strong>Buy ({entryAction})</strong> on <strong>{watched.universe}</strong> ({watched.timeframe} bars) when{" "}
          {entryConditions.map((c, i) => (
            <span key={c.id}>
              {i > 0 ? ` ${c.join} ` : ""}
              <code className="rounded bg-surface-2 px-1 py-0.5 font-mono text-[11px] text-primary">
                {formatConditionText(c)}
              </code>
            </span>
          ))}
          . Exit automatically if{" "}
          {exitConditions.map((c, i) => (
            <span key={c.id}>
              {i > 0 ? ` ${c.join} ` : ""}
              <code className="rounded bg-surface-2 px-1 py-0.5 font-mono text-[11px]">
                {formatConditionText(c)}
              </code>
            </span>
          ))}
          , or at <strong>-{watched.stopLossPct}% stop-loss</strong> / <strong>+{watched.takeProfitPct}% take-profit</strong>.
        </p>
      </div>

      <form onSubmit={form.handleSubmit(onSubmit)} className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Left column: metadata + rules */}
        <div className="space-y-4 xl:col-span-8">
          <Card className="border-border bg-card">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <FlaskConical className="size-4 text-primary" />
                Strategy Definition
              </CardTitle>
              <CardDescription className="text-xs">
                Core metadata, instrument universe and execution timeframe
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="stg-name" className="text-xs">
                  Strategy Name
                </Label>
                <Input
                  id="stg-name"
                  {...form.register("name")}
                  className="h-8 bg-surface-2 text-xs"
                />
                {form.formState.errors.name && (
                  <p className="text-[11px] text-negative">{form.formState.errors.name.message}</p>
                )}
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="stg-desc" className="text-xs">
                  Hypothesis &amp; Description
                </Label>
                <Textarea
                  id="stg-desc"
                  rows={2}
                  {...form.register("description")}
                  className="bg-surface-2 text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="stg-universe" className="text-xs">
                  Asset Universe
                </Label>
                <Input
                  id="stg-universe"
                  {...form.register("universe")}
                  className="h-8 bg-surface-2 text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1.5">
                  <Label htmlFor="stg-timeframe" className="text-xs">Timeframe</Label>
                  <Select
                    value={watched.timeframe}
                    onValueChange={(v) => form.setValue("timeframe", v as Timeframe)}
                  >
                    <SelectTrigger id="stg-timeframe" className="h-8 bg-surface-2 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(["1m", "5m", "15m", "1H", "4H", "1D", "1W"] as Timeframe[]).map((tf) => (
                        <SelectItem key={tf} value={tf}>
                          {tf}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="stg-category" className="text-xs">Strategy Type</Label>
                  <Select
                    value={watched.category}
                    onValueChange={(v) => form.setValue("category", v as StrategyFormValues["category"])}
                  >
                    <SelectTrigger id="stg-category" className="h-8 bg-surface-2 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(
                        [
                          "Momentum",
                          "Mean Reversion",
                          "Trend Following",
                          "Volatility",
                          "Statistical Arbitrage",
                          "Rotation",
                        ] as const
                      ).map((cat) => (
                        <SelectItem key={cat} value={cat}>
                          {cat}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardContent>
          </Card>

          <ConditionBuilder
            title="Entry Conditions"
            action={entryAction}
            onActionChange={setEntryAction}
            conditions={entryConditions}
            onChange={setEntryConditions}
            actionOptions={[
              { value: "BUY", label: "BUY" },
              { value: "SELL", label: "SELL (Short)" },
            ]}
          />

          <ConditionBuilder
            title="Exit Conditions"
            action={exitAction}
            onActionChange={setExitAction}
            conditions={exitConditions}
            onChange={setExitConditions}
            actionOptions={[
              { value: "EXIT_LONG", label: "EXIT LONG" },
              { value: "EXIT_SHORT", label: "EXIT SHORT" },
            ]}
          />
        </div>

        {/* Right column: sizing, risk & rule preview */}
        <div className="space-y-4 xl:col-span-4">
          <Card className="border-border bg-card">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold">Position Sizing &amp; Risk</CardTitle>
              <CardDescription className="text-xs">
                Capital allocation and automated risk controls
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="space-y-1.5">
                <Label htmlFor="stg-sizing-method" className="text-xs">Sizing Method</Label>
                <Select
                  value={watched.sizingMethod}
                  onValueChange={(v) => form.setValue("sizingMethod", v as PositionSizingMethod)}
                >
                  <SelectTrigger id="stg-sizing-method" className="h-8 bg-surface-2 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="percent_equity">% of Portfolio Equity</SelectItem>
                    <SelectItem value="volatility_target">Volatility Target</SelectItem>
                    <SelectItem value="fixed_quantity">Fixed Quantity</SelectItem>
                    <SelectItem value="kelly_fraction">Fractional Kelly</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <Label htmlFor="stg-sizing-value" className="text-[11px] text-muted-foreground">Size / Weight (%)</Label>
                  <Input
                    id="stg-sizing-value"
                    type="number"
                    step="0.5"
                    {...form.register("sizingValue", { valueAsNumber: true })}
                    className="h-8 bg-surface-2 text-xs num"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="stg-max-positions" className="text-[11px] text-muted-foreground">Max Open Positions</Label>
                  <Input
                    id="stg-max-positions"
                    type="number"
                    {...form.register("maxOpenPositions", { valueAsNumber: true })}
                    className="h-8 bg-surface-2 text-xs num"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="stg-stop-loss" className="text-[11px] text-muted-foreground">Stop Loss (%)</Label>
                  <Input
                    id="stg-stop-loss"
                    type="number"
                    step="0.5"
                    {...form.register("stopLossPct", { valueAsNumber: true })}
                    className="h-8 bg-surface-2 text-xs num"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="stg-take-profit" className="text-[11px] text-muted-foreground">Take Profit (%)</Label>
                  <Input
                    id="stg-take-profit"
                    type="number"
                    step="0.5"
                    {...form.register("takeProfitPct", { valueAsNumber: true })}
                    className="h-8 bg-surface-2 text-xs num"
                  />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <Label htmlFor="stg-max-daily-loss" className="text-[11px] text-muted-foreground">
                    Max Daily Drawdown Limit (%)
                  </Label>
                  <Input
                    id="stg-max-daily-loss"
                    type="number"
                    step="0.5"
                    {...form.register("maxDailyLossPct", { valueAsNumber: true })}
                    className="h-8 bg-surface-2 text-xs num"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-md border border-border/70 bg-surface-2/50 px-3 py-2">
                <div>
                  <div className="font-medium text-foreground">ATR Trailing Stop</div>
                  <div className="text-[11px] text-subtle">Ratchet stop on favourable moves</div>
                </div>
                <Switch aria-label="Enable ATR trailing stop" checked={trailingStop} onCheckedChange={setTrailingStop} />
              </div>
            </CardContent>
          </Card>

          <Card className="border-border bg-card">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-1.5 text-sm font-semibold">
                <Code2 className="size-4 text-primary" />
                Compiled Rule Specification
              </CardTitle>
              <CardDescription className="text-xs">
                Persisted visual rule specification (executable in Backtesting Studio)
              </CardDescription>
            </CardHeader>
            <CardContent>
              <pre className="overflow-x-auto rounded-md border border-border bg-background p-3 font-mono text-[11px] leading-relaxed text-muted-foreground">
                <code>
                  {`# ${watched.name} (${watched.timeframe})\n`}
                  {`# Universe: ${watched.universe}\n\n`}
                  {`ENTRY:\n`}
                  {entryConditions
                    .map((c, i) => `  ${i === 0 ? "IF " : c.join.padEnd(3, " ")} ${formatConditionText(c)}`)
                    .join("\n")}
                  {`\n  THEN GENERATE ${entryAction} SIGNAL\n\n`}
                  {`EXIT:\n`}
                  {exitConditions
                    .map((c, i) => `  ${i === 0 ? "IF " : c.join.padEnd(3, " ")} ${formatConditionText(c)}`)
                    .join("\n")}
                  {`\n  THEN GENERATE ${exitAction} SIGNAL\n\n`}
                  {`RISK:\n  SL: -${watched.stopLossPct}% | TP: +${watched.takeProfitPct}% | Trailing: ${trailingStop ? "ON" : "OFF"}`}
                </code>
              </pre>
            </CardContent>
          </Card>
        </div>
      </form>
    </div>
  );
}
