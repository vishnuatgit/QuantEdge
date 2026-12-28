"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Copy, Store } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/layout/page-header";
import { useQuantEdge } from "@/components/providers/quantedge-store";
import { FilterBar } from "@/components/shared/filter-bar";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { API_BASE_URL } from "@/lib/api-client";

interface TemplateItem {
  id: string;
  strategy_key: string;
  name: string;
  category: string;
  status: string;
  backtestable: boolean;
  indicators: string[];
  timeframes: string[];
  risk_profile: string;
  entry_logic: string;
  exit_logic: string;
  description: string;
}

const CATS = ["All", "Trend Following", "Momentum", "Mean Reversion", "Breakout", "Statistical", "Options"];

export default function StrategyMarketplacePage() {
  const router = useRouter();
  const { activeUserId, activeWorkspace } = useQuantEdge();
  const [templates, setTemplates] = React.useState<TemplateItem[]>([]);
  const [category, setCategory] = React.useState("All");
  const [search, setSearch] = React.useState("");

  React.useEffect(() => {
    let active = true;
    fetch(`${API_BASE_URL}/marketplace/templates`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d?.templates) setTemplates(d.templates);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return templates.filter(
      (t) =>
        (category === "All" || t.category === category) &&
        (!q || t.name.toLowerCase().includes(q) || t.description.toLowerCase().includes(q)),
    );
  }, [templates, category, search]);

  const handleClone = async (tpl: TemplateItem) => {
    try {
      const res = await fetch(`${API_BASE_URL}/marketplace/clone/${encodeURIComponent(tpl.id)}`, {
        method: "POST",
        headers: { "X-User-Id": activeUserId, "X-Workspace-Id": activeWorkspace.id },
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.detail ?? "Clone failed");
        return;
      }
      toast.success(`Cloned "${data.name}" into your workspace Strategy Library`);
      router.push("/strategies");
    } catch {
      toast.error("Backend unreachable");
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Strategy Marketplace"
        description="Curated systematic strategy templates with transparent entry/exit rules, risk profiles and honest implementation status."
        badge={<StatusBadge label="Verified Methodology · No Return Guarantees" tone="warning" dot />}
      />

      <div className="overflow-x-auto pb-1">
        <Tabs value={category} onValueChange={setCategory}>
          <TabsList className="bg-surface-2">
            {CATS.map((c) => (
              <TabsTrigger key={c} value={c} className="text-xs">
                {c}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>

      <FilterBar search={search} onSearchChange={setSearch} placeholder="Search templates by name or logic..." />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {filtered.map((t) => (
          <Card key={t.id} className="flex flex-col justify-between border-border bg-card">
            <CardHeader className="pb-2">
              <div className="flex items-start justify-between gap-2">
                <CardTitle className="flex items-center gap-1.5 text-sm font-semibold">
                  <Store className="size-3.5 text-primary" />
                  {t.name}
                </CardTitle>
                <StatusBadge
                  label={t.status}
                  tone={t.status === "OPERATIONAL" ? "positive" : "neutral"}
                  dot
                />
              </div>
              <CardDescription className="text-xs">{t.description}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs">
              <div className="space-y-1 rounded border border-border/60 bg-surface-2/40 p-2.5 text-[11px]">
                <div><strong className="text-foreground">Entry:</strong> {t.entry_logic}</div>
                <div><strong className="text-foreground">Exit:</strong> {t.exit_logic}</div>
                <div className="text-subtle"><strong className="text-muted-foreground">Risk:</strong> {t.risk_profile}</div>
              </div>
              <Button
                size="sm"
                variant={t.status === "OPERATIONAL" ? "default" : "outline"}
                disabled={t.status !== "OPERATIONAL"}
                onClick={() => void handleClone(t)}
                className="w-full text-xs"
              >
                <Copy className="size-3.5" />
                {t.status === "OPERATIONAL" ? "Clone to My Library" : "Planned (Not Yet Executable)"}
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
