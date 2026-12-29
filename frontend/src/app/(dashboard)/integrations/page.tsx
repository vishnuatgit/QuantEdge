"use client";

import * as React from "react";
import { Check, Plug } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/layout/page-header";
import { useQuantEdge } from "@/components/providers/quantedge-store";
import { FilterBar } from "@/components/shared/filter-bar";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { quantEdgeApi, type BackendProviderMeta } from "@/lib/api-client";
import type { IntegrationCategory } from "@/types";

const CATEGORIES: ("All" | IntegrationCategory)[] = [
  "All",
  "Market Data",
  "Brokerages",
  "Analytics",
  "Developer Tools",
];

export default function IntegrationsPage() {
  const { integrations, toggleIntegration, activeWorkspace, activeUserId } = useQuantEdge();
  const [category, setCategory] = React.useState<"All" | IntegrationCategory>("All");
  const [search, setSearch] = React.useState("");
  const [persisted, setPersisted] = React.useState<Record<string, boolean>>({});
  const [providers, setProviders] = React.useState<BackendProviderMeta[]>([]);

  React.useEffect(() => {
    let active = true;
    Promise.all([
      quantEdgeApi.getSettings().catch(() => ({ integrations: {} })),
      quantEdgeApi.getProviders().catch(() => ({ providers: [] })),
    ]).then(([setRes, provRes]) => {
      if (!active) return;
      setPersisted((setRes.integrations ?? {}) as Record<string, boolean>);
      setProviders(provRes.providers);
    });
    return () => {
      active = false;
    };
  }, [activeWorkspace.id, activeUserId]);

  const handleToggle = async (id: string, name: string, current: boolean) => {
    const next = !current;
    toggleIntegration(id);
    setPersisted((prev) => ({ ...prev, [id]: next }));
    try {
      await quantEdgeApi.patchSettings({ integrations: { [id]: next } });
      toast.success(`${name} ${next ? "enabled" : "disabled"} in ${activeWorkspace.name}`);
    } catch {
      toast.error("Failed to persist integration setting");
    }
  };

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return integrations.filter((item) => {
      if (category !== "All" && item.category !== category) return false;
      if (
        q &&
        !item.name.toLowerCase().includes(q) &&
        !item.description.toLowerCase().includes(q) &&
        !item.capabilities.some((c) => c.toLowerCase().includes(q))
      ) {
        return false;
      }
      return true;
    });
  }, [integrations, category, search]);

  const isEnabled = (id: string, fallback: boolean) =>
    id in persisted ? Boolean(persisted[id]) : fallback;

  const connectedCount = integrations.filter((i) => isEnabled(i.id, i.status === "connected")).length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Integrations"
        description={`Workspace-persisted integration toggles alongside live backend market data adapter states (${activeWorkspace.name}).`}
        badge={<StatusBadge label={`${connectedCount} Enabled · Backend-Persisted`} tone="brand" dot />}
      />

      {providers.length > 0 && (
        <Card className="border-border bg-card">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Live Backend Market Data Adapters</CardTitle>
            <CardDescription className="text-xs">Reflects real `.env` credentials configured on FastAPI</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {providers.map((p) => (
              <StatusBadge
                key={p.id}
                label={`${p.id}: ${p.configured ? "ACTIVE" : "UNSUBSCRIBED"}`}
                tone={p.configured ? "positive" : "neutral"}
                dot
              />
            ))}
          </CardContent>
        </Card>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="group"
          aria-label="Filter integrations by category"
          className="inline-flex min-h-9 flex-wrap items-center gap-1 rounded-lg bg-surface-2 p-1"
        >
          {CATEGORIES.map((cat) => {
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                aria-pressed={active}
                onClick={() => setCategory(cat)}
                className={`inline-flex h-7 shrink-0 items-center rounded-md px-2.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  active
                    ? "bg-surface text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        <FilterBar search={search} onSearchChange={setSearch} placeholder="Search integrations or capabilities..." />
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {filtered.map((item) => {
          const enabled = isEnabled(item.id, item.status === "connected");
          return (
            <Card key={item.id} className="flex flex-col justify-between border-border bg-card">
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div
                      className="flex size-9 shrink-0 items-center justify-center rounded-md border border-border text-xs font-bold"
                      style={{ backgroundColor: `${item.color}18`, color: item.color }}
                    >
                      {item.initials}
                    </div>
                    <div>
                      <CardTitle className="text-sm font-semibold">{item.name}</CardTitle>
                      <div className="text-[11px] text-subtle">{item.category} · {item.region}</div>
                    </div>
                  </div>
                  <StatusBadge label={enabled ? "Enabled" : "Available"} tone={enabled ? "positive" : "neutral"} dot />
                </div>
                <CardDescription className="pt-1 text-xs">{item.description}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex flex-wrap gap-1.5">
                  {item.capabilities.map((c) => (
                    <span key={c} className="rounded bg-surface-2 px-1.5 py-0.5 text-[10px] text-muted-foreground">{c}</span>
                  ))}
                </div>
                <Button
                  size="sm"
                  variant={enabled ? "outline" : "default"}
                  className="w-full text-xs"
                  onClick={() => void handleToggle(item.id, item.name, enabled)}
                >
                  {enabled ? <Check className="size-3.5" /> : <Plug className="size-3.5" />}
                  {enabled ? "Disconnect (Workspace)" : "Enable (Workspace Demo)"}
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
