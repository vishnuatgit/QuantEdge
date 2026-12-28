"use client";

import * as React from "react";
import { Cpu } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { FilterBar } from "@/components/shared/filter-bar";
import { StatusBadge } from "@/components/shared/status-badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { API_BASE_URL } from "@/lib/api-client";

interface AlgoItem {
  id: string;
  name: string;
  category: string;
  kind: string;
  status: string;
  warmup_bars: number;
  description: string;
}

const CATEGORIES = ["All", "Trend", "Momentum", "Mean Reversion", "Volatility", "Volume", "Statistical", "Options Analytics"];

export default function AlgorithmLibraryPage() {
  const [items, setItems] = React.useState<AlgoItem[]>([]);
  const [category, setCategory] = React.useState("All");
  const [search, setSearch] = React.useState("");

  React.useEffect(() => {
    let active = true;
    fetch(`${API_BASE_URL}/algorithms/catalogue`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d?.algorithms) setItems(d.algorithms);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter(
      (i) =>
        (category === "All" || i.category === category) &&
        (!q || i.name.toLowerCase().includes(q) || i.description.toLowerCase().includes(q)),
    );
  }, [items, category, search]);

  const operationalCount = items.filter((i) => i.status === "OPERATIONAL").length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Algorithm & Indicator Library"
        description="Centralized catalogue of causal technical indicators, statistical methods and options analytics with honest implementation status."
        badge={<StatusBadge label={`${operationalCount} Operational / ${items.length} Total`} tone="brand" dot />}
      />

      <div className="overflow-x-auto pb-1">
        <Tabs value={category} onValueChange={setCategory}>
          <TabsList className="bg-surface-2">
            {CATEGORIES.map((c) => (
              <TabsTrigger key={c} value={c} className="text-xs">
                {c}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>

      <FilterBar search={search} onSearchChange={setSearch} placeholder="Search indicators, statistical methods..." />

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {filtered.map((a) => (
          <Card key={a.id} className="border-border bg-card">
            <CardHeader className="pb-2">
              <div className="flex items-start justify-between gap-2">
                <CardTitle className="flex items-center gap-1.5 text-sm font-semibold">
                  <Cpu className="size-3.5 text-primary" />
                  {a.name}
                </CardTitle>
                <StatusBadge
                  label={a.status}
                  tone={a.status === "OPERATIONAL" ? "positive" : "neutral"}
                  dot
                />
              </div>
              <CardDescription className="text-xs">{a.description}</CardDescription>
            </CardHeader>
            <CardContent className="flex items-center justify-between text-[11px] text-subtle">
              <span>{a.category} · {a.kind}</span>
              <span className="font-mono">Warm-up: {a.warmup_bars} bars</span>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
