"use client";

import * as React from "react";
import { AlertTriangle, Database, RefreshCw, Upload } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/layout/page-header";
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
import { quantEdgeApi, type BackendProviderMeta } from "@/lib/api-client";

export default function DataSourcesPage() {
  const [providers, setProviders] = React.useState<BackendProviderMeta[]>([]);
  const [offline, setOffline] = React.useState(false);
  const [instrumentId, setInstrumentId] = React.useState("NSE:RELIANCE");
  const [timeframe, setTimeframe] = React.useState("1d");
  const [file, setFile] = React.useState<File | null>(null);
  const [uploading, setUploading] = React.useState(false);

  const load = React.useCallback(async () => {
    try {
      const res = await quantEdgeApi.getProviders();
      setProviders(res.providers);
      setOffline(false);
    } catch {
      setOffline(true);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    quantEdgeApi
      .getProviders()
      .then((res) => {
        if (!active) return;
        setProviders(res.providers);
        setOffline(false);
      })
      .catch(() => {
        if (active) setOffline(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setUploading(true);
    try {
      const res = await quantEdgeApi.importCsv(instrumentId, timeframe, file);
      toast.success(
        `Imported ${res.inserted_rows} validated bars (${res.data_source_type}) for ${instrumentId}`,
      );
      setFile(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "CSV validation failed");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Data Sources"
        description="Provider-independent Indian market data adapters (NSE, BSE, TrueData, CSV Importer, Sample Dataset) with strict provenance."
        badge={
          <StatusBadge
            label={offline ? "Backend Offline" : `${providers.length} Registered Adapters`}
            tone={offline ? "warning" : "brand"}
            dot
          />
        }
        actions={
          <Button variant="outline" size="sm" onClick={() => void load()}>
            <RefreshCw className="size-3.5" />
            Refresh Status
          </Button>
        }
      />

      {offline && (
        <div className="flex items-start gap-2.5 rounded-lg border border-warning/40 bg-warning/10 px-3.5 py-2.5 text-xs">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />
          <p className="text-muted-foreground">
            Backend not reachable. Start FastAPI (`uvicorn app.main:app --port 8000`) to inspect
            licensed provider status and import historical CSV datasets.
          </p>
        </div>
      )}

      {/* Provider Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {providers.map((p) => (
          <Card key={p.id} className="border-border bg-card">
            <CardHeader className="pb-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                    <Database className="size-4 text-primary" />
                    {p.name}
                  </CardTitle>
                  <CardDescription className="mt-1 text-xs">{p.status_message}</CardDescription>
                </div>
                <StatusBadge
                  label={p.configured ? p.source_type : "UNSUBSCRIBED"}
                  tone={
                    !p.configured
                      ? "neutral"
                      : p.source_type === "SIMULATED"
                        ? "warning"
                        : "positive"
                  }
                  dot
                />
              </div>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              <div className="flex flex-wrap gap-1.5">
                {p.supported_exchanges.map((ex) => (
                  <span key={ex} className="rounded bg-surface-2 px-2 py-0.5 font-mono text-[10px]">
                    {ex}
                  </span>
                ))}
                {p.supported_frequencies.map((tf) => (
                  <span
                    key={tf}
                    className="rounded border border-border px-2 py-0.5 font-mono text-[10px] text-subtle"
                  >
                    {tf}
                  </span>
                ))}
              </div>
              <p className="text-[11px] text-subtle">
                {p.requires_subscription
                  ? "Never silently falls back to simulated data when credentials are absent."
                  : "Available offline for local development and validation."}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Validated CSV Historical Dataset Importer */}
      <Card className="border-border bg-card">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-sm font-semibold">
            <Upload className="size-4 text-primary" />
            Import Historical OHLCV CSV Dataset
          </CardTitle>
          <CardDescription className="text-xs">
            Required columns: <code>timestamp,open,high,low,close,volume</code>. Validates OHLC
            bounds before persisting as <code>IMPORTED</code> data.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleUpload} className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div className="space-y-1">
              <Label className="text-xs">Instrument</Label>
              <Select value={instrumentId} onValueChange={setInstrumentId}>
                <SelectTrigger className="h-8 bg-surface-2 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="NSE:RELIANCE">NSE:RELIANCE</SelectItem>
                  <SelectItem value="NSE:HDFCBANK">NSE:HDFCBANK</SelectItem>
                  <SelectItem value="NSE:INFY">NSE:INFY</SelectItem>
                  <SelectItem value="NSE:TCS">NSE:TCS</SelectItem>
                  <SelectItem value="BSE:500325">BSE:500325 (RELIANCE BSE)</SelectItem>
                  <SelectItem value="NSE:NIFTY50">NSE:NIFTY50</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Timeframe</Label>
              <Select value={timeframe} onValueChange={setTimeframe}>
                <SelectTrigger className="h-8 bg-surface-2 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {["1d", "1h", "30m", "15m", "5m", "1m"].map((tf) => (
                    <SelectItem key={tf} value={tf}>
                      {tf}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">CSV File</Label>
              <Input
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="h-8 bg-surface-2 text-xs"
              />
            </div>

            <div className="flex items-end">
              <Button type="submit" size="sm" className="w-full" disabled={!file || uploading || offline}>
                <Upload className="size-3.5" />
                {uploading ? "Validating..." : "Validate & Import"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
