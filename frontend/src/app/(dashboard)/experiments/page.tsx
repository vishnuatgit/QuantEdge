"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, FlaskConical, RefreshCw } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/states";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { quantEdgeApi, type BackendExperimentSummary } from "@/lib/api-client";
import { formatDateTime, formatPercent, formatRatio } from "@/lib/format";

export default function ExperimentTrackingPage() {
  const [experiments, setExperiments] = React.useState<BackendExperimentSummary[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [offline, setOffline] = React.useState(false);

  const load = React.useCallback(async () => {
    setLoading(true);
    setOffline(false);
    try {
      const res = await quantEdgeApi.listExperiments();
      setExperiments(res.experiments);
    } catch {
      setOffline(true);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    quantEdgeApi
      .listExperiments()
      .then((res) => {
        if (!active) return;
        setExperiments(res.experiments);
        setOffline(false);
      })
      .catch(() => {
        if (active) setOffline(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Experiment Tracking"
        description="Persisted event-driven backtest experiments with data provenance, Sharpe ratios and overfitting warnings."
        badge={
          <StatusBadge
            label={offline ? "Backend Offline" : `${experiments.length} Saved Runs`}
            tone={offline ? "warning" : "brand"}
            dot
          />
        }
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
              <RefreshCw className="size-3.5" />
              Refresh
            </Button>
            <Button size="sm" asChild>
              <Link href="/backtesting">
                <FlaskConical className="size-3.5" />
                Run New Backtest
              </Link>
            </Button>
          </>
        }
      />

      {offline && (
        <Card className="border-warning/35 bg-warning/8">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm text-warning">
              <AlertTriangle className="size-4" />
              FastAPI Backend Not Reachable
            </CardTitle>
            <CardDescription className="text-xs text-muted-foreground">
              Start the Python backend (`uvicorn app.main:app --port 8000`) to load persisted
              experiments from PostgreSQL / SQLite.
            </CardDescription>
          </CardHeader>
        </Card>
      )}

      {!offline && experiments.length === 0 && !loading ? (
        <EmptyState
          title="No backtest experiments recorded yet"
          description="Run an event-driven backtest in Backtesting Studio to persist and compare experiments here."
          action={
            <Button size="sm" asChild>
              <Link href="/backtesting">Go to Backtesting Studio</Link>
            </Button>
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-surface-2/60 text-[11px] font-semibold tracking-wider text-subtle uppercase">
                <th className="px-3 py-2.5">Run ID</th>
                <th className="px-3 py-2.5">Strategy</th>
                <th className="px-3 py-2.5">Instrument</th>
                <th className="px-3 py-2.5">Source</th>
                <th className="px-3 py-2.5 text-right">Total Return</th>
                <th className="px-3 py-2.5 text-right">Sharpe</th>
                <th className="px-3 py-2.5 text-right">Max DD</th>
                <th className="px-3 py-2.5 text-right">Trades</th>
                <th className="px-3 py-2.5 text-right">Created</th>
                <th className="px-3 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {experiments.map((exp) => (
                <tr key={exp.run_id} className="transition-colors duration-150 hover:bg-surface-2/70">
                  <td className="px-3 py-2.5 font-mono text-[11px] font-medium text-foreground">
                    {exp.run_id}
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="font-semibold text-foreground">{exp.strategy_name}</div>
                    <div className="text-[10px] text-subtle">
                      {exp.start_date} → {exp.end_date} ({exp.timeframe})
                    </div>
                  </td>
                  <td className="px-3 py-2.5 font-mono text-xs">
                    <Link
                      href={`/markets?symbol=${encodeURIComponent(exp.instrument_id)}`}
                      className="text-foreground transition-colors hover:text-primary hover:underline"
                    >
                      {exp.instrument_id}
                    </Link>
                  </td>
                  <td className="px-3 py-2.5">
                    <StatusBadge
                      label={exp.data_source_type}
                      tone={exp.data_source_type === "IMPORTED" ? "positive" : "warning"}
                    />
                  </td>
                  <td
                    className={`px-3 py-2.5 text-right font-semibold num ${
                      (exp.metrics.total_return ?? 0) >= 0 ? "text-positive" : "text-negative"
                    }`}
                  >
                    {formatPercent(exp.metrics.total_return ?? 0)}
                  </td>
                  <td className="px-3 py-2.5 text-right num">
                    {formatRatio(exp.metrics.sharpe_ratio ?? 0)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-negative num">
                    {formatPercent(exp.metrics.max_drawdown ?? 0)}
                  </td>
                  <td className="px-3 py-2.5 text-right num">{exp.trades_count}</td>
                  <td className="px-3 py-2.5 text-right text-subtle num">
                    {formatDateTime(exp.created_at)}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <Button variant="outline" size="xs" asChild>
                        <Link
                          href={`/backtesting?strategy=${encodeURIComponent(exp.strategy_id || exp.strategy_name)}&symbol=${encodeURIComponent(exp.instrument_id)}`}
                        >
                          Re-Run
                        </Link>
                      </Button>
                      <Button variant="ghost" size="xs" className="text-primary" asChild>
                        <Link href={`/execution?symbol=${encodeURIComponent(exp.instrument_id)}`}>
                          Trade
                        </Link>
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
