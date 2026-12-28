"use client";

import * as React from "react";
import { CheckCircle2, Code2, ExternalLink, RefreshCw, XCircle } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { API_BASE_URL, quantEdgeApi } from "@/lib/api-client";

const ENDPOINTS = [
  { method: "GET", path: "/health", desc: "Service health, currency (INR), timezone (Asia/Kolkata) and paper-only mode." },
  { method: "GET", path: "/market-data/providers", desc: "List NSE, BSE, TrueData, CSV Importer and Sample provider metadata." },
  { method: "GET", path: "/market-data/instruments", desc: "Search NSE/BSE equities, indices and derivative contract specifications." },
  { method: "GET", path: "/market-data/historical", desc: "Retrieve OHLCV bars with strict provenance (never silently falls back)." },
  { method: "POST", path: "/market-data/import-csv", desc: "Upload and validate historical OHLCV CSV files (data_source_type=IMPORTED)." },
  { method: "GET / POST", path: "/strategies", desc: "List or create visual/Python strategies with lifecycle state machine." },
  { method: "PATCH", path: "/strategies/{id}/lifecycle", desc: "Transition strategy (draft → validated → backtested → approved → paper_trading → paused)." },
  { method: "POST", path: "/backtests/run", desc: "Run event-driven Python backtest with IS/OOS, walk-forward and Monte Carlo." },
  { method: "GET", path: "/backtests", desc: "List persisted backtest experiments." },
  { method: "GET", path: "/paper/account", desc: "Fetch ₹10,00,000 paper account valuation and accounting ledger reconciliation." },
  { method: "POST", path: "/paper/orders", desc: "Submit simulated MARKET/LIMIT/STOP order with pre-trade risk enforcement." },
  { method: "GET", path: "/paper/ledger", desc: "Inspect immutable financial accounting ledger entries and statutory cost breakdowns." },
  { method: "GET / PATCH", path: "/risk/analytics · /risk/config", desc: "Portfolio VaR/CVaR/correlation matrix and kill-switch / risk-limit controls." },
];

export default function DeveloperApiPage() {
  const [health, setHealth] = React.useState<{ ok: boolean; detail: string }>({
    ok: false,
    detail: "Checking...",
  });

  const ping = React.useCallback(async () => {
    try {
      const h = await quantEdgeApi.health();
      setHealth({ ok: true, detail: `${h.service} · ${h.currency} · ${h.timezone}` });
    } catch {
      setHealth({ ok: false, detail: `Unreachable at ${API_BASE_URL}` });
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    quantEdgeApi
      .health()
      .then((h) => {
        if (active) setHealth({ ok: true, detail: `${h.service} · ${h.currency} · ${h.timezone}` });
      })
      .catch(() => {
        if (active) setHealth({ ok: false, detail: `Unreachable at ${API_BASE_URL}` });
      });
    return () => {
      active = false;
    };
  }, []);

  const docsUrl = API_BASE_URL.replace(/\/api\/v1$/, "/docs");

  return (
    <div className="space-y-5">
      <PageHeader
        title="Developer API"
        description="REST API documentation, OpenAPI Swagger explorer and live backend connectivity diagnostics."
        badge={
          <StatusBadge
            label={health.ok ? "Backend Connected" : "Backend Offline"}
            tone={health.ok ? "positive" : "warning"}
            dot
          />
        }
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => void ping()}>
              <RefreshCw className="size-3.5" />
              Ping Health
            </Button>
            <Button size="sm" asChild>
              <a href={docsUrl} target="_blank" rel="noreferrer">
                OpenAPI Swagger
                <ExternalLink className="size-3.5" />
              </a>
            </Button>
          </>
        }
      />

      <Card className="border-border bg-card">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm font-semibold">
            {health.ok ? (
              <CheckCircle2 className="size-4 text-positive" />
            ) : (
              <XCircle className="size-4 text-warning" />
            )}
            Base URL: <code className="font-mono text-primary">{API_BASE_URL}</code>
          </CardTitle>
          <CardDescription className="text-xs">{health.detail}</CardDescription>
        </CardHeader>
      </Card>

      <Card className="border-border bg-card">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-sm font-semibold">
            <Code2 className="size-4 text-primary" />
            Core REST Endpoints
          </CardTitle>
        </CardHeader>
        <CardContent className="divide-y divide-border/60 text-xs">
          {ENDPOINTS.map((ep) => (
            <div key={ep.path} className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2.5">
                <span className="rounded bg-primary/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-primary">
                  {ep.method}
                </span>
                <code className="font-mono font-medium text-foreground">{ep.path}</code>
              </div>
              <span className="text-muted-foreground">{ep.desc}</span>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
