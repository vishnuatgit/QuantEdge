"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, CheckCircle2, Code2, GitCommit, Play, ShieldAlert, XCircle } from "lucide-react";
import { toast } from "sonner";

import { EquityCurveChart } from "@/components/charts/equity-curve-chart";
import { PageHeader } from "@/components/layout/page-header";
import { useQuantEdge } from "@/components/providers/quantedge-store";
import { MetricCard } from "@/components/shared/metric-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { quantEdgeApi } from "@/lib/api-client";
import { formatDateTime, formatMoney, formatPercent, formatRatio } from "@/lib/format";

const STARTER_PYTHON = `import pandas as pd

def generate_signals(df: pd.DataFrame, params: dict) -> pd.Series:
    """
    QuantEdge Python Strategy SDK (Causal — zero look-ahead).
    Return +1 (BUY), -1 (SELL), or 0 (HOLD) aligned to df.index.
    """
    fast = int(params.get("fast_period", 9))
    slow = int(params.get("slow_period", 21))
    ema_fast = df["close"].ewm(span=fast, adjust=False).mean()
    ema_slow = df["close"].ewm(span=slow, adjust=False).mean()

    sig = pd.Series(0, index=df.index, dtype=int)
    buy = (ema_fast > ema_slow) & (ema_fast.shift(1) <= ema_slow.shift(1))
    sell = (ema_fast < ema_slow) & (ema_fast.shift(1) >= ema_slow.shift(1))
    print(f"Signals generated: {int(buy.sum())} buys, {int(sell.sum())} sells")
    return sig.mask(buy, 1).mask(sell, -1)
`;

export default function PythonWorkspacePage() {
  const { activeUserId, activeWorkspace } = useQuantEdge();
  const [code, setCode] = React.useState(STARTER_PYTHON);
  const [instrumentId, setInstrumentId] = React.useState("NSE:RELIANCE");
  const [providerId, setProviderId] = React.useState("quantedge_sample");
  const [commitMsg, setCommitMsg] = React.useState("v1: 9/21 EMA SDK strategy");
  const [running, setRunning] = React.useState(false);
  const [versions, setVersions] = React.useState<
    { id: string; version_number: number; commit_message: string; author_user_id: string; created_at: string }[]
  >([]);
  const [validation, setValidation] = React.useState<{
    valid: boolean;
    errors: string[];
    warnings: string[];
    execution_policy: string;
  } | null>(null);
  const [runResult, setRunResult] = React.useState<Awaited<ReturnType<typeof quantEdgeApi.runPythonBacktest>> | null>(null);

  React.useEffect(() => {
    let active = true;
    quantEdgeApi
      .listStrategyVersions("stg-ema-crossover")
      .then((res) => {
        if (active) setVersions(res.versions);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [activeWorkspace.id, activeUserId]);

  const validateCode = async () => {
    try {
      const data = await quantEdgeApi.validatePythonStrategy(code);
      setValidation(data);
      toast[data.valid ? "success" : "error"](
        data.valid ? "AST Security & SDK Validation Passed" : "Security or Syntax Issues Detected",
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Permission denied or validation error");
    }
  };

  const runSandbox = async () => {
    setRunning(true);
    try {
      const res = await quantEdgeApi.runPythonBacktest({
        source_code: code,
        instrument_id: instrumentId,
        provider_id: providerId,
        timeframe: "1d",
        start_date: providerId === "csv_imported" ? "2019-01-01" : "2024-06-01",
        end_date: providerId === "csv_imported" ? "2021-04-30" : "2026-12-28",
        initial_capital: 1_000_000,
      });
      setRunResult(res);
      toast.success(`Sandboxed backtest ${res.run_id} finished in ${res.runtime_ms}ms`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Sandbox execution failed");
    } finally {
      setRunning(false);
    }
  };

  const saveVersion = async () => {
    try {
      const data = await quantEdgeApi.saveStrategyVersion("stg-ema-crossover", {
        commit_message: commitMsg,
        python_code: code,
      });
      toast.success(`Saved Strategy Version v${data.version_number}`);
      const list = await quantEdgeApi.listStrategyVersions("stg-ema-crossover");
      setVersions(list.versions);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save version");
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Python Strategy Workspace"
        description="Developer Mode SDK editor with AST validation, isolated subprocess sandbox backtesting (-I, whitelisted imports, 6s timeout) and version control."
        badge={<StatusBadge label="Isolated Subprocess Sandbox" tone="positive" dot />}
        actions={
          <>
            <Button variant="outline" size="sm" asChild>
              <Link href={`/markets?symbol=${encodeURIComponent(instrumentId)}`}>
                Spot Chart
                <ArrowUpRight className="size-3.5" />
              </Link>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <Link href={`/backtesting?symbol=${encodeURIComponent(instrumentId)}`}>
                Backtest Studio
                <ArrowUpRight className="size-3.5" />
              </Link>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <Link href={`/execution?symbol=${encodeURIComponent(instrumentId)}`}>
                Paper Trade
                <ArrowUpRight className="size-3.5" />
              </Link>
            </Button>
            <Button variant="outline" size="sm" onClick={() => void validateCode()}>
              <Code2 className="size-3.5" />
              Validate AST
            </Button>
            <Button size="sm" onClick={() => void runSandbox()} disabled={running}>
              <Play className="size-3.5" />
              {running ? "Running Sandbox..." : "Run Sandboxed Backtest"}
            </Button>
            <Button variant="outline" size="sm" onClick={() => void saveVersion()}>
              <GitCommit className="size-3.5" />
              Save Version
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Card className="border-border bg-card xl:col-span-8">
          <CardHeader className="pb-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-sm font-semibold">strategy.py (QuantEdge SDK)</CardTitle>
                <CardDescription className="text-xs">
                  Allowed imports: <code>pandas</code>, <code>numpy</code>, <code>math</code>. Executes in isolated child process.
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="w-40">
                  <Label htmlFor="py-instrument" className="sr-only">Instrument</Label>
                  <Select value={instrumentId} onValueChange={setInstrumentId}>
                    <SelectTrigger id="py-instrument" className="h-8 w-full bg-surface-2 py-0 text-xs text-foreground">
                      <SelectValue placeholder="Instrument">{instrumentId}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {["NSE:RELIANCE", "NSE:HDFCBANK", "NSE:ICICIBANK", "NSE:INFY", "NSE:TCS", "NSE:BHARTIARTL"].map((s) => (
                        <SelectItem key={s} value={s}>{s}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="w-48">
                  <Label htmlFor="py-provider" className="sr-only">Provider</Label>
                  <Select value={providerId} onValueChange={setProviderId}>
                    <SelectTrigger id="py-provider" className="h-8 w-full bg-surface-2 py-0 text-xs text-foreground">
                      <SelectValue placeholder="Provider">
                        {providerId === "csv_imported" ? "Kaggle NSE (IMPORTED)" : "Sample (SIMULATED)"}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="quantedge_sample">Sample (SIMULATED)</SelectItem>
                      <SelectItem value="csv_imported">Kaggle NSE (IMPORTED)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <Textarea
              aria-label="Python strategy source code"
              rows={15}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="bg-background font-mono text-xs"
            />
            <Input
              value={commitMsg}
              onChange={(e) => setCommitMsg(e.target.value)}
              placeholder="Version commit message..."
              className="h-8 bg-surface-2 text-xs"
            />
          </CardContent>
        </Card>

        <Card className="border-border bg-card xl:col-span-4">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Sandbox Diagnostics &amp; Versions</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            {validation ? (
              <>
                <div className="flex items-center gap-2 font-semibold">
                  {validation.valid ? (
                    <CheckCircle2 className="size-4 text-positive" />
                  ) : (
                    <XCircle className="size-4 text-negative" />
                  )}
                  <span>{validation.valid ? "AST Passed" : "Blocked by Security Policy"}</span>
                </div>
                {validation.errors.map((e, i) => (
                  <div key={i} className="rounded border border-negative/40 bg-negative/10 p-2 text-negative">
                    {e}
                  </div>
                ))}
              </>
            ) : (
              <div className="flex items-start gap-2 rounded border border-border bg-surface-2/40 p-2.5 text-muted-foreground">
                <ShieldAlert className="mt-0.5 size-4 shrink-0 text-primary" />
                <p>Click <strong>Run Sandboxed Backtest</strong> to execute your strategy inside an isolated Python process with ₹10L capital.</p>
              </div>
            )}

            {runResult && (
              <div className="space-y-1.5 rounded border border-primary/30 bg-primary/8 p-2.5 text-[11px]">
                <div className="font-semibold text-primary">
                  Run {runResult.run_id} · {runResult.runtime_ms}ms
                </div>
                <div className="text-muted-foreground">
                  Signals: {runResult.signal_summary.buy} BUY / {runResult.signal_summary.sell} SELL
                </div>
                {runResult.logs.map((ln, i) => (
                  <div key={i} className="font-mono text-[10px] text-foreground/90">
                    &gt; {ln}
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-1.5 pt-2">
              <div className="eyebrow">Saved Strategy Versions</div>
              {versions.length === 0 ? (
                <div className="text-[11px] text-subtle">No versions saved yet.</div>
              ) : (
                versions.slice(0, 5).map((v) => (
                  <div key={v.id} className="rounded border border-border/60 bg-surface-2/40 p-2 text-[11px]">
                    <div className="font-semibold text-foreground">
                      v{v.version_number} · {v.commit_message}
                    </div>
                    <div className="text-[10px] text-subtle">
                      {v.author_user_id} · {formatDateTime(v.created_at)}
                    </div>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {runResult && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <MetricCard
              label="Total Return"
              value={formatPercent(runResult.metrics.total_return ?? 0)}
              delta={formatMoney((runResult.metrics.final_equity ?? 1_000_000) - 1_000_000, { decimals: 0, signed: true })}
              deltaTone={(runResult.metrics.total_return ?? 0) >= 0 ? "positive" : "negative"}
            />
            <MetricCard label="Sharpe Ratio" value={formatRatio(runResult.metrics.sharpe_ratio ?? 0)} />
            <MetricCard label="Max Drawdown" value={formatPercent(runResult.metrics.max_drawdown ?? 0)} deltaTone="negative" />
            <MetricCard label="Total Trades" value={String(runResult.metrics.total_trades ?? 0)} sublabel={`Win Rate ${formatPercent(runResult.metrics.win_rate ?? 0, { signed: false, decimals: 1 })}`} />
          </div>
          <Card className="border-border bg-card">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold">Sandboxed Strategy Equity Curve ({instrumentId})</CardTitle>
              <CardDescription className="text-xs">{runResult.isolation}</CardDescription>
            </CardHeader>
            <CardContent>
              <EquityCurveChart data={runResult.equity_curve} currency="INR" showBenchmark height={260} />
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
