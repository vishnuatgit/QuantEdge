"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, Play, ShieldAlert, Sliders } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/layout/page-header";
import { ActionClarityBar, ActionHint } from "@/components/shared/action-clarity";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { quantEdgeApi } from "@/lib/api-client";
import { formatPercent, formatRatio } from "@/lib/format";

export default function ParameterOptimizerPage() {
  const [strategyKey, setStrategyKey] = React.useState("macd_momentum");
  const [instrumentId, setInstrumentId] = React.useState("NSE:BHARTIARTL");
  const [providerId, setProviderId] = React.useState("quantedge_sample");
  const [running, setRunning] = React.useState(false);
  const [result, setResult] = React.useState<{
    methodology: string;
    recommended_parameters: Record<string, number>;
    candidates: {
      parameters: Record<string, number>;
      robustness_score: number;
      overfitting_risk: string;
      in_sample: { total_return: number; sharpe_ratio: number; max_drawdown: number; trades: number };
      out_of_sample: { total_return: number; sharpe_ratio: number; max_drawdown: number; trades: number };
    }[];
  } | null>(null);

  const runOpt = async () => {
    setRunning(true);
    try {
      const res = await quantEdgeApi.optimizeParameters({
        strategy_key: strategyKey,
        instrument_id: instrumentId,
        provider_id: providerId,
        start_date: providerId === "csv_imported" ? "2018-01-01" : "2024-06-01",
        end_date: providerId === "csv_imported" ? "2021-04-30" : "2026-12-28",
      });
      setResult(res as unknown as typeof result);
      toast.success("Walk-forward 70/30 optimization complete");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Optimization failed");
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Parameter Optimizer"
        description="Chronological 70% In-Sample / 30% Out-of-Sample walk-forward screening across all 11 equity/statistical strategies."
        badge={<StatusBadge label="Anti-Overfitting Ranked" tone="brand" dot />}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <ActionHint tip="Tests the selected strategy & NSE instrument in Backtesting Studio with full trade log and Monte Carlo.">
              <Button variant="outline" size="sm" asChild>
                <Link
                  href={`/backtesting?strategy=${encodeURIComponent(strategyKey)}&symbol=${encodeURIComponent(instrumentId)}`}
                >
                  Backtest
                  <ArrowUpRight className="size-3.5" />
                </Link>
              </Button>
            </ActionHint>
            <ActionHint tip="Opens Execution Center with this NSE instrument pre-filled on the virtual ₹10L order ticket.">
              <Button variant="outline" size="sm" asChild>
                <Link href={`/execution?symbol=${encodeURIComponent(instrumentId)}`}>
                  Paper Trade
                  <ArrowUpRight className="size-3.5" />
                </Link>
              </Button>
            </ActionHint>
            <ActionHint tip="Splits history 70% In-Sample / 30% Out-of-Sample and ranks parameter combos by robustness.">
              <Button size="sm" onClick={() => void runOpt()} disabled={running}>
                <Play className="size-3.5" />
                {running ? "Optimizing..." : "Run Walk-Forward Optimizer"}
              </Button>
            </ActionHint>
          </div>
        }
      />

      <ActionClarityBar
        dataLabel={providerId === "csv_imported" ? "Real NSE 2016–2021 (IMPORTED)" : "Sample Dataset (SIMULATED)"}
        dataTone={providerId === "csv_imported" ? "positive" : "warning"}
        items={[
          { action: "Run Walk-Forward Optimizer", outcome: "Splits 70% In-Sample / 30% Out-of-Sample and flags overfitting" },
          { action: "Backtest / Paper Trade", outcome: "Carries your selected strategy & instrument directly to testing or execution" },
        ]}
      />

      <Card className="border-border bg-card">
        <CardContent className="grid grid-cols-1 gap-3 pt-4 sm:grid-cols-4">
          <div className="space-y-1">
            <Label htmlFor="opt-strategy" className="text-xs">Strategy (All 11 Equity/Stat)</Label>
            <Select value={strategyKey} onValueChange={setStrategyKey}>
              <SelectTrigger id="opt-strategy" className="h-8 bg-surface-2 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="macd_momentum">MACD Momentum</SelectItem>
                <SelectItem value="ema_crossover">EMA Crossover</SelectItem>
                <SelectItem value="sma_crossover">SMA Golden/Death Cross</SelectItem>
                <SelectItem value="supertrend_trend">Supertrend Follower</SelectItem>
                <SelectItem value="roc_momentum">ROC Velocity Momentum</SelectItem>
                <SelectItem value="rsi_mean_reversion">RSI Mean Reversion</SelectItem>
                <SelectItem value="bollinger_reversal">Bollinger Band Reversal</SelectItem>
                <SelectItem value="vwap_reversion">VWAP Deviation Reversion</SelectItem>
                <SelectItem value="donchian_breakout">Donchian Breakout</SelectItem>
                <SelectItem value="opening_range_breakout">Range Volume Breakout</SelectItem>
                <SelectItem value="pairs_trading">Statistical Pairs (Proxy)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="opt-instrument" className="text-xs">NSE Instrument</Label>
            <Select value={instrumentId} onValueChange={setInstrumentId}>
              <SelectTrigger id="opt-instrument" className="h-8 bg-surface-2 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                {["NSE:BHARTIARTL", "NSE:RELIANCE", "NSE:HDFCBANK", "NSE:ICICIBANK", "NSE:INFY", "NSE:TCS", "NSE:LT", "NSE:BAJFINANCE"].map((s) => (
                  <SelectItem key={s} value={s}>{s}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="opt-provider" className="text-xs">Data Source</Label>
            <Select value={providerId} onValueChange={setProviderId}>
              <SelectTrigger id="opt-provider" className="h-8 bg-surface-2 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="quantedge_sample">Sample (SIMULATED)</SelectItem>
                <SelectItem value="csv_imported">Kaggle NSE (Split-Adjusted)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-end">
            <div className="flex items-center gap-1.5 rounded border border-warning/30 bg-warning/10 px-2.5 py-1.5 text-[11px] text-warning">
              <ShieldAlert className="size-3.5 shrink-0" />
              Penalizes IS→OOS Sharpe decay
            </div>
          </div>
        </CardContent>
      </Card>

      {result && (
        <Card className="border-border bg-card">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <Sliders className="size-4 text-primary" />
              Ranked Parameter Candidates
            </CardTitle>
            <CardDescription className="text-xs">{result.methodology}</CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-[11px] text-subtle uppercase">
                  <th className="py-2">Parameters</th>
                  <th className="py-2 text-right">IS Return / Sharpe</th>
                  <th className="py-2 text-right">OOS Return / Sharpe</th>
                  <th className="py-2 text-right">OOS Max DD</th>
                  <th className="py-2 text-right">Robustness</th>
                  <th className="py-2 text-right">Overfit Risk</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {result.candidates.map((c, idx) => (
                  <tr
                    key={idx}
                    className={`transition-colors duration-150 hover:bg-surface-2/70 ${idx === 0 ? "bg-primary/5" : ""}`}
                  >
                    <td className="py-2 font-mono text-[11px] text-foreground">
                      {JSON.stringify(c.parameters)}
                    </td>
                    <td className="py-2 text-right num">
                      {formatPercent(c.in_sample.total_return)} / {formatRatio(c.in_sample.sharpe_ratio)}
                    </td>
                    <td className="py-2 text-right font-semibold num">
                      {formatPercent(c.out_of_sample.total_return)} / {formatRatio(c.out_of_sample.sharpe_ratio)}
                    </td>
                    <td className="py-2 text-right text-negative num">
                      {formatPercent(c.out_of_sample.max_drawdown)}
                    </td>
                    <td className="py-2 text-right font-semibold text-primary num">
                      {c.robustness_score.toFixed(2)}
                    </td>
                    <td className="py-2 text-right">
                      <StatusBadge
                        label={c.overfitting_risk}
                        tone={c.overfitting_risk === "HIGH" ? "negative" : "positive"}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
