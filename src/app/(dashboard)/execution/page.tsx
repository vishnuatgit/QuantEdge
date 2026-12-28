"use client";

import * as React from "react";
import { Activity, CheckCircle2, Cpu, Pause, Play, Server, ShieldAlert } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/layout/page-header";
import { useQuantEdge } from "@/components/providers/quantedge-store";
import { MetricCard } from "@/components/shared/metric-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { PositionsTable } from "@/components/tables/positions-table";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getInstrument } from "@/data/market";
import { EXECUTIONS, ORDERS } from "@/data/mock/orders";
import { PORTFOLIO_SUMMARY, POSITIONS } from "@/data/portfolio";
import { formatDateTime, formatMoney, formatNumber, formatPrice } from "@/lib/format";

const SYSTEM_COMPONENTS = [
  { name: "Paper Order Router", status: "Operational (Sim)", latency: "14 ms", uptime: "99.98%" },
  { name: "Signal Dispatcher", status: "Operational (Sim)", latency: "9 ms", uptime: "99.99%" },
  { name: "Pre-Trade Risk Guard", status: "Operational (Sim)", latency: "3 ms", uptime: "100.0%" },
  { name: "Simulated Fill Engine", status: "Operational (Sim)", latency: "22 ms", uptime: "99.95%" },
];

export default function ExecutionCenterPage() {
  const { strategies, updateStrategyStatus } = useQuantEdge();
  const [enginePaused, setEnginePaused] = React.useState(false);

  const avgSlippage =
    EXECUTIONS.reduce((a, e) => a + e.slippageBps, 0) / Math.max(EXECUTIONS.length, 1);
  const avgLatency =
    EXECUTIONS.reduce((a, e) => a + e.latencyMs, 0) / Math.max(EXECUTIONS.length, 1);
  const fillRate =
    ORDERS.filter((o) => o.status === "filled").length / Math.max(ORDERS.length, 1);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Execution Center"
        description="Paper trading account monitor, simulated fills, order statistics, strategy execution status and system health."
        badge={<StatusBadge label="SIMULATED PAPER TRADING" tone="warning" dot />}
        actions={
          <Button
            variant={enginePaused ? "default" : "outline"}
            size="sm"
            onClick={() => {
              setEnginePaused((p) => !p);
              toast.info(
                enginePaused
                  ? "Simulated paper engine resumed (UI demo toggle)"
                  : "Simulated paper engine paused (UI demo toggle)",
              );
            }}
          >
            {enginePaused ? (
              <>
                <Play className="size-3.5" />
                Resume Paper Engine
              </>
            ) : (
              <>
                <Pause className="size-3.5" />
                Pause Paper Engine
              </>
            )}
          </Button>
        }
      />

      <div className="flex items-start gap-2.5 rounded-lg border border-warning/35 bg-warning/10 px-3.5 py-2.5 text-xs">
        <ShieldAlert className="mt-0.5 size-4 shrink-0 text-warning" />
        <p className="text-muted-foreground">
          <strong className="font-semibold text-foreground">
            Paper Trading Simulation Only:
          </strong>{" "}
          This module demonstrates execution telemetry using mock data. No live brokerage APIs,
          order routing or real financial transactions exist in this prototype.
        </p>
      </div>

      {/* Paper Account & Execution KPIs */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Paper Account Equity"
          value={formatMoney(PORTFOLIO_SUMMARY.totalValue, { decimals: 0 })}
          delta="Account #QE-PAPER-001"
          icon={Activity}
        />
        <MetricCard
          label="Execution Status"
          value={enginePaused ? "Paused (Sim)" : "Running (Sim)"}
          delta={`${strategies.filter((s) => s.status === "active").length} active sleeves`}
          deltaTone={enginePaused ? "warning" : "positive"}
          icon={Cpu}
        />
        <MetricCard
          label="Simulated Fill Rate"
          value={`${(fillRate * 100).toFixed(1)}%`}
          sublabel={`${EXECUTIONS.length} recent fills`}
          icon={CheckCircle2}
        />
        <MetricCard
          label="Avg. Sim Latency / Slippage"
          value={`${avgLatency.toFixed(0)} ms`}
          sublabel={`${avgSlippage >= 0 ? "+" : ""}${avgSlippage.toFixed(1)} bps avg`}
          icon={Server}
        />
      </div>

      {/* Strategy Execution Status + System Health */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="border-border bg-card lg:col-span-7">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Strategy Execution Status (Sim)</CardTitle>
            <CardDescription className="text-xs">
              Toggle local paper execution state per systematic strategy
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {strategies.slice(0, 6).map((s) => (
              <div
                key={s.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/60 bg-surface-2/40 px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-medium text-foreground">{s.name}</div>
                  <div className="text-[11px] text-subtle">
                    {s.universe} · {s.timeframe} · {s.signalsToday} signals today
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge
                    label={s.status === "active" ? "Active (Sim)" : s.status}
                    tone={s.status === "active" ? "positive" : "warning"}
                    dot
                  />
                  <Button
                    variant="outline"
                    size="xs"
                    onClick={() => {
                      const next = s.status === "active" ? "paused" : "active";
                      updateStrategyStatus(s.id, next);
                      toast.info(`${s.name} set to ${next} (demo state)`);
                    }}
                  >
                    {s.status === "active" ? "Pause" : "Resume"}
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="border-border bg-card lg:col-span-5">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">System Health (Simulated)</CardTitle>
            <CardDescription className="text-xs">
              Mock execution pipeline component telemetry
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {SYSTEM_COMPONENTS.map((comp) => (
              <div
                key={comp.name}
                className="flex items-center justify-between rounded-md border border-border/60 bg-surface-2/40 px-3 py-2.5 text-xs"
              >
                <div>
                  <div className="font-medium text-foreground">{comp.name}</div>
                  <div className="text-[11px] text-subtle">
                    Latency {comp.latency} · Uptime {comp.uptime}
                  </div>
                </div>
                <StatusBadge label={comp.status} tone="positive" dot />
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Recent Simulated Executions */}
      <Card className="border-border bg-card">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">Recent Simulated Executions</CardTitle>
          <CardDescription className="text-xs">
            Paper fills with simulated slippage and latency metrics
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border text-[11px] font-semibold tracking-wider text-subtle uppercase">
                <th className="px-2 py-2">Exec ID</th>
                <th className="px-2 py-2">Order ID</th>
                <th className="px-2 py-2">Instrument</th>
                <th className="px-2 py-2">Side</th>
                <th className="px-2 py-2 text-right">Qty</th>
                <th className="px-2 py-2 text-right">Fill Price</th>
                <th className="px-2 py-2 text-right">Slippage</th>
                <th className="px-2 py-2 text-right">Latency</th>
                <th className="px-2 py-2 text-right">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {EXECUTIONS.map((ex) => {
                const inst = getInstrument(ex.symbol);
                return (
                  <tr key={ex.id} className="hover:bg-surface-2/40">
                    <td className="px-2 py-2 font-mono text-[11px]">{ex.id}</td>
                    <td className="px-2 py-2 font-mono text-[11px] text-subtle">{ex.orderId}</td>
                    <td className="px-2 py-2 font-semibold text-foreground">
                      {inst?.displaySymbol ?? ex.symbol}
                    </td>
                    <td className="px-2 py-2">
                      <StatusBadge
                        label={ex.side}
                        tone={ex.side === "BUY" ? "positive" : "negative"}
                      />
                    </td>
                    <td className="px-2 py-2 text-right num">
                      {formatNumber(ex.quantity, { decimals: ex.quantity < 1 ? 2 : 0 })}
                    </td>
                    <td className="px-2 py-2 text-right font-medium num">
                      {formatPrice(ex.price, inst?.currency ?? "INR")}
                    </td>
                    <td
                      className={`px-2 py-2 text-right num ${
                        ex.slippageBps <= 0 ? "text-positive" : "text-warning"
                      }`}
                    >
                      {ex.slippageBps > 0 ? "+" : ""}
                      {ex.slippageBps.toFixed(1)} bps
                    </td>
                    <td className="px-2 py-2 text-right text-muted-foreground num">
                      {ex.latencyMs} ms
                    </td>
                    <td className="px-2 py-2 text-right text-subtle num">
                      {formatDateTime(ex.timestamp)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Simulated Positions preview */}
      <div className="space-y-2">
        <h2 className="text-sm font-semibold text-foreground">Simulated Open Positions</h2>
        <PositionsTable positions={POSITIONS.slice(0, 6)} compact />
      </div>
    </div>
  );
}
