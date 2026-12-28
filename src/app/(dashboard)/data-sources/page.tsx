"use client";

import * as React from "react";
import { Database, Info, Power, RefreshCw } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/layout/page-header";
import { useQuantEdge } from "@/components/providers/quantedge-store";
import { MetricCard } from "@/components/shared/metric-card";
import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { formatDateTime } from "@/lib/format";
import type { ConnectionStatus } from "@/types";

const STATUS_TONE: Record<ConnectionStatus, StatusTone> = {
  connected: "positive",
  degraded: "warning",
  disconnected: "neutral",
  syncing: "info",
};

export default function DataSourcesPage() {
  const { dataProviders, toggleDataProvider, syncDataProvider } = useQuantEdge();

  const connectedCount = dataProviders.filter(
    (p) => p.status === "connected" || p.status === "degraded",
  ).length;
  const totalRequests = dataProviders.reduce((a, p) => a + p.requestsToday, 0);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Data Sources"
        description="Hypothetical market data providers, coverage tiers and synchronization telemetry."
        badge={<StatusBadge label="Simulated Adapters · No Live APIs" tone="warning" dot />}
      />

      <div className="flex items-start gap-2.5 rounded-lg border border-border bg-surface/70 px-3.5 py-2.5 text-xs text-muted-foreground">
        <Info className="mt-0.5 size-4 shrink-0 text-primary" />
        <p>
          No external API keys are collected or stored in Phase 1. Connection toggles and sync
          actions operate purely on local frontend state to preview the Data Sources experience.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <MetricCard
          label="Configured Providers"
          value={String(dataProviders.length)}
          sublabel="Hypothetical adapters"
          icon={Database}
        />
        <MetricCard
          label="Active Connections (Sim)"
          value={`${connectedCount} / ${dataProviders.length}`}
          deltaTone="positive"
        />
        <MetricCard
          label="Simulated Requests Today"
          value={totalRequests.toLocaleString("en-US")}
          sublabel="Mock telemetry"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {dataProviders.map((provider) => {
          const isConnected = provider.status === "connected" || provider.status === "degraded";
          const usagePct =
            provider.requestLimit > 0
              ? Math.min(100, (provider.requestsToday / provider.requestLimit) * 100)
              : 0;
          return (
            <Card key={provider.id} className="border-border bg-card">
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <CardTitle className="text-sm font-semibold">{provider.name}</CardTitle>
                      <StatusBadge
                        label={provider.status.charAt(0).toUpperCase() + provider.status.slice(1)}
                        tone={STATUS_TONE[provider.status]}
                        dot
                      />
                    </div>
                    <CardDescription className="mt-1 text-xs">
                      {provider.description}
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="flex flex-wrap gap-1.5">
                  {provider.categories.map((cat) => (
                    <span
                      key={cat}
                      className="rounded bg-surface-2 px-2 py-0.5 text-[11px] text-foreground"
                    >
                      {cat}
                    </span>
                  ))}
                  {provider.coverage.map((cov) => (
                    <span
                      key={cov}
                      className="rounded border border-border/70 px-2 py-0.5 text-[10px] text-subtle"
                    >
                      {cov}
                    </span>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2 rounded-md border border-border/60 bg-surface-2/40 p-2.5 text-[11px]">
                  <div>
                    <div className="text-subtle">Last Synchronization</div>
                    <div className="mt-0.5 font-medium text-foreground num">
                      {provider.lastSync ? formatDateTime(provider.lastSync) : "Not connected"}
                    </div>
                  </div>
                  <div>
                    <div className="text-subtle">Simulated Latency</div>
                    <div className="mt-0.5 font-medium text-foreground num">
                      {provider.latencyMs !== null ? `${provider.latencyMs} ms` : "—"}
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-subtle">Daily Quota (Demo)</span>
                    <span className="text-muted-foreground num">
                      {provider.requestsToday.toLocaleString()} /{" "}
                      {provider.requestLimit.toLocaleString()}
                    </span>
                  </div>
                  <Progress value={usagePct} className="h-1.5 bg-surface-2" />
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <Button
                    variant="outline"
                    size="xs"
                    disabled={!isConnected}
                    onClick={() => {
                      syncDataProvider(provider.id);
                      toast.success(`Simulated sync completed for ${provider.name}`);
                    }}
                  >
                    <RefreshCw className="size-3" />
                    Sync Now
                  </Button>
                  <Button
                    variant={isConnected ? "ghost" : "default"}
                    size="xs"
                    onClick={() => {
                      toggleDataProvider(provider.id);
                      toast.info(
                        isConnected
                          ? `Disconnected ${provider.name} (demo state)`
                          : `Connected ${provider.name} (demo state)`,
                      );
                    }}
                  >
                    <Power className="size-3" />
                    {isConnected ? "Disconnect" : "Connect Demo"}
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
