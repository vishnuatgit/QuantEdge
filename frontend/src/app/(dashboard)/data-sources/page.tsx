"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, ArrowUpRight, Calendar, Database, Download, ExternalLink, FileSpreadsheet, RefreshCw, Upload } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/layout/page-header";
import { ActionClarityBar } from "@/components/shared/action-clarity";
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
import {
  quantEdgeApi,
  type BackendBhavcopyImportResponse,
  type BackendMarketCalendarResponse,
  type BackendProviderMeta,
  type NseMarketPulseResponse,
} from "@/lib/api-client";

export default function DataSourcesPage() {
  const [providers, setProviders] = React.useState<BackendProviderMeta[]>([]);
  const [calendar, setCalendar] = React.useState<BackendMarketCalendarResponse | null>(null);
  const [offline, setOffline] = React.useState(false);

  // Single-instrument OHLCV CSV state
  const [instrumentId, setInstrumentId] = React.useState("NSE:RELIANCE");
  const [timeframe, setTimeframe] = React.useState("1d");
  const [file, setFile] = React.useState<File | null>(null);
  const [uploading, setUploading] = React.useState(false);

  // Official NSE/BSE EOD Bhavcopy CSV state
  const [bhavFile, setBhavFile] = React.useState<File | null>(null);
  const [tradeDate, setTradeDate] = React.useState("");
  const [applyCorpActions, setApplyCorpActions] = React.useState(true);
  const [bhavUploading, setBhavUploading] = React.useState(false);
  const [bhavSummary, setBhavSummary] = React.useState<BackendBhavcopyImportResponse | null>(null);

  // NSE Market Pulse CSV snapshot uploader state
  const [pulseSnapshot, setPulseSnapshot] = React.useState<NseMarketPulseResponse | null>(null);
  const [pulseFeedType, setPulseFeedType] = React.useState<
    "gainers" | "losers" | "52w_high" | "52w_low" | "nifty50" | "preopen"
  >("nifty50");
  const [pulseFile, setPulseFile] = React.useState<File | null>(null);
  const [pulseUploading, setPulseUploading] = React.useState(false);

  const load = React.useCallback(async () => {
    try {
      const [provRes, calRes, pulseRes] = await Promise.all([
        quantEdgeApi.getProviders(),
        quantEdgeApi.getMarketCalendar(),
        quantEdgeApi.getNseMarketPulse().catch(() => null),
      ]);
      setProviders(provRes.providers);
      setCalendar(calRes);
      if (pulseRes) setPulseSnapshot(pulseRes);
      setOffline(false);
    } catch {
      setOffline(true);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    Promise.all([
      quantEdgeApi.getProviders(),
      quantEdgeApi.getMarketCalendar(),
      quantEdgeApi.getNseMarketPulse().catch(() => null),
    ])
      .then(([provRes, calRes, pulseRes]) => {
        if (!active) return;
        setProviders(provRes.providers);
        setCalendar(calRes);
        if (pulseRes) setPulseSnapshot(pulseRes);
        setOffline(false);
      })
      .catch(() => {
        if (active) setOffline(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const handlePulseUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pulseFile) return;
    setPulseUploading(true);
    try {
      const csvText = await pulseFile.text();
      const res = await quantEdgeApi.uploadNseMarketPulse(pulseFeedType, csvText);
      setPulseSnapshot(res);
      setPulseFile(null);
      toast.success(
        `Updated NSE Market Pulse (${res.uploaded_feed}) with ${res.uploaded_rows} rows`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Market Pulse CSV upload failed");
    } finally {
      setPulseUploading(false);
    }
  };

  const handleBhavcopyUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bhavFile) return;
    setBhavUploading(true);
    try {
      const res = await quantEdgeApi.importBhavcopy(bhavFile, {
        tradeDate: tradeDate.trim() || undefined,
        applyCorporateActions: applyCorpActions,
      });
      setBhavSummary(res);
      toast.success(
        `Imported ${res.inserted_rows} ${res.exchange} EOD bars (${res.detected_format})`,
      );
      setBhavFile(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Bhavcopy import failed");
    } finally {
      setBhavUploading(false);
    }
  };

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

  const downloadSampleBhavcopy = () => {
    const sample = [
      "TradDt,Src,FinInstrmId,TckrSymb,SctySrs,OpnPric,HghPric,LwPric,ClsPric,TtlTradgVol",
      "2026-12-28,NSE,2885,RELIANCE,EQ,1292.00,1318.40,1287.50,1312.25,11420000",
      "2026-12-28,NSE,1333,HDFCBANK,EQ,1745.00,1768.20,1738.00,1761.80,14250000",
      "2026-12-28,NSE,1594,INFY,EQ,1890.00,1922.50,1884.10,1915.40,6830000",
      "2026-12-28,NSE,11536,TCS,EQ,4112.00,4154.00,4098.00,4146.75,2045000",
      "2026-12-28,NSE,4963,ICICIBANK,EQ,1284.00,1302.90,1279.50,1298.60,10890000",
    ].join("\n");
    const blob = new Blob([sample], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "Sample_BhavCopy_NSE_UDiFF_20261228.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast.success("Downloaded Sample_BhavCopy_NSE_UDiFF_20261228.csv — upload it below to test!");
  };

  const session = calendar?.session;
  const sessionTone =
    session?.nse_equity === "OPEN"
      ? "positive"
      : session?.nse_equity === "PRE_OPEN" || session?.nse_equity === "POST_CLOSE"
        ? "warning"
        : "neutral";

  return (
    <div className="space-y-5">
      <PageHeader
        title="Data Sources"
        description="Provider-independent Indian market data adapters (NSE, BSE, TrueData, Official EOD Bhavcopy, CSV Importer, Sample Dataset) with strict provenance."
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
            licensed provider status, IST holiday calendar, and import historical CSV datasets.
          </p>
        </div>
      )}

      <ActionClarityBar
        dataLabel="19,770 Kaggle NSE Bars + 6 NSE Pulse CSVs Pre-Loaded"
        dataTone="positive"
        items={[
          { action: "Upload OHLCV CSV", outcome: "Validates OHLC bounds and makes candles immediately usable in Markets & Backtesting" },
          { action: "Upload NSE Pulse CSV", outcome: "Refreshes NIFTY 50, Pre-Open, Gainers/Losers & Screener platform-wide" },
        ]}
      />

      {/* IST Market Session & Official NSE/BSE Holiday Calendar */}
      {calendar && session && (
        <Card className="border-border bg-card">
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                  <Calendar className="size-4 text-primary" />
                  NSE / BSE Exchange Calendar ({calendar.year}) · Asia/Kolkata
                </CardTitle>
                <CardDescription className="mt-1 text-xs">{session.session_hours}</CardDescription>
              </div>
              <StatusBadge
                label={
                  session.holiday_name
                    ? `${session.nse_equity} · ${session.holiday_name}`
                    : session.nse_equity
                }
                tone={sessionTone}
                dot
              />
            </div>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <div className="rounded-md border border-border bg-surface-2 px-3 py-2">
                <div className="text-[11px] text-subtle">Current IST Time</div>
                <div className="mt-0.5 font-mono text-xs font-medium text-foreground tabular-nums">
                  {session.timestamp_ist.replace("T", " ").slice(0, 19)} IST
                </div>
              </div>
              <div className="rounded-md border border-border bg-surface-2 px-3 py-2">
                <div className="text-[11px] text-subtle">Previous Trading Day</div>
                <div className="mt-0.5 font-mono text-xs font-medium text-foreground tabular-nums">
                  {session.previous_trading_day}
                </div>
              </div>
              <div className="rounded-md border border-border bg-surface-2 px-3 py-2">
                <div className="text-[11px] text-subtle">Next Trading Day</div>
                <div className="mt-0.5 font-mono text-xs font-medium text-foreground tabular-nums">
                  {session.next_trading_day}
                </div>
              </div>
            </div>

            <div className="max-h-36 overflow-y-auto rounded-md border border-border bg-surface-2 p-2">
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                {calendar.holidays.map((h) => (
                  <div
                    key={h.date}
                    className="flex items-center justify-between gap-2 rounded border border-border/60 bg-card px-2.5 py-1.5"
                  >
                    <span className="truncate font-medium text-foreground">{h.name}</span>
                    <span className="shrink-0 font-mono text-[10px] text-subtle tabular-nums">
                      {h.date}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Official Indian Market Data Sources */}
      <Card className="border-border bg-card">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-sm font-semibold">
            <Database className="size-4 text-primary" />
            Official Indian Market Data Sources
          </CardTitle>
          <CardDescription className="text-xs">
            QuantEdge never scrapes undocumented exchange endpoints. Use official public EOD archives or connect a licensed live data feed.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-3 text-xs md:grid-cols-2">
          {[
            {
              title: "NSE India Official Daily Bhavcopy (EOD CSV)",
              badge: "PUBLIC · OFFICIAL",
              tone: "positive" as const,
              desc: "Capital Market → CM-UDiFF Common Bhavcopy. Upload directly in the Bhavcopy Importer below.",
              href: "https://www.nseindia.com/all-reports",
              cta: "Open NSE All Reports",
            },
            {
              title: "BSE India Official Daily Bhavcopy (EOD CSV)",
              badge: "PUBLIC · OFFICIAL",
              tone: "positive" as const,
              desc: "Equity Bhavcopy CSV (matches BSE scrip codes like 500325). Pass Trade Date for legacy files.",
              href: "https://www.bseindia.com/markets/MarketInfo/BhavCopy.aspx",
              cta: "Open BSE Bhavcopy",
            },
            {
              title: "Kaggle NIFTY 50 Historical Archive (2000–2021)",
              badge: "PRE-LOADED · 19,770 BARS",
              tone: "brand" as const,
              desc: "Already split/bonus-adjusted in your local DB. Select CSV Imported (IMPORTED) in Backtesting Studio.",
              href: "https://www.kaggle.com/datasets/rohanrao/nifty50-stock-market-data",
              cta: "View Dataset on Kaggle",
            },
            {
              title: "Licensed Live / Intraday Feeds",
              badge: "LICENSED · REAL-TIME",
              tone: "neutral" as const,
              desc: "NSE Data & Analytics, BSE Market Data, TrueData, or broker APIs (Kite Connect, Upstox, Fyers, Dhan).",
              href: "https://www.nseindia.com/static/market-data/real-time-data-subscription",
              cta: "View NSE Licensing",
            },
          ].map((src) => (
            <div
              key={src.title}
              className="qe-interactive flex flex-col justify-between gap-2 rounded-md border border-border bg-surface-2/60 p-3"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="font-semibold text-foreground">{src.title}</span>
                  <StatusBadge label={src.badge} tone={src.tone} />
                </div>
                <p className="text-[11px] leading-relaxed text-muted-foreground">{src.desc}</p>
              </div>
              <a
                href={src.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex w-fit items-center gap-1 text-[11px] font-medium text-primary hover:underline"
              >
                {src.cta}
                <ExternalLink className="size-3" />
              </a>
            </div>
          ))}
        </CardContent>
      </Card>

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

      {/* Official NSE / BSE EOD Bhavcopy Archive Importer */}
      <Card className="border-border bg-card">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <FileSpreadsheet className="size-4 text-primary" />
                Import Official NSE / BSE EOD Bhavcopy CSV
              </CardTitle>
              <CardDescription className="mt-1 text-xs">
                Auto-detects <code>NSE UDiFF</code>, <code>NSE Legacy CM</code>, and{" "}
                <code>BSE Legacy Equity</code> Bhavcopy schemas. Zero scraping — download official EOD
                reports manually and ingest them here as verified <code>END_OF_DAY</code> bars.
              </CardDescription>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={downloadSampleBhavcopy}>
              <Download className="size-3.5" />
              Sample NSE UDiFF CSV
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <form onSubmit={handleBhavcopyUpload} className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="ds-bhav-file" className="text-xs">Bhavcopy CSV File</Label>
              <Input
                id="ds-bhav-file"
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => setBhavFile(e.target.files?.[0] ?? null)}
                className="h-8 bg-surface-2 text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="ds-bhav-date" className="text-xs">Trade Date (legacy BSE only)</Label>
              <Input
                id="ds-bhav-date"
                type="date"
                value={tradeDate}
                onChange={(e) => setTradeDate(e.target.value)}
                className="h-8 bg-surface-2 text-xs tabular-nums"
              />
            </div>

            <div className="flex items-end">
              <Button
                type="submit"
                size="sm"
                className="w-full"
                disabled={!bhavFile || bhavUploading || offline}
              >
                <Upload className="size-3.5" />
                {bhavUploading ? "Importing..." : "Import Bhavcopy"}
              </Button>
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground sm:col-span-4">
              <input
                type="checkbox"
                checked={applyCorpActions}
                onChange={(e) => setApplyCorpActions(e.target.checked)}
                className="size-4 accent-primary"
              />
              Apply verified NSE split &amp; bonus backward corporate-action adjustment
            </label>
          </form>

          {bhavSummary && (
            <div className="rounded-md border border-border bg-surface-2 px-3 py-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge label={bhavSummary.data_source_type} tone="positive" dot />
                <span className="font-mono text-[11px] text-foreground">
                  {bhavSummary.exchange} · {bhavSummary.detected_format}
                </span>
                <span className="text-muted-foreground tabular-nums">
                  Inserted: <strong className="text-foreground">{bhavSummary.inserted_rows}</strong>{" "}
                  · Duplicates skipped:{" "}
                  <strong className="text-foreground">{bhavSummary.skipped_duplicates}</strong> ·
                  Unmatched symbols:{" "}
                  <strong className="text-foreground">{bhavSummary.unmatched_count}</strong>
                </span>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Official NSE / BSE Market Pulse CSV Snapshot Uploader */}
      <Card id="nse-pulse-upload" className="border-border bg-card">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <Upload className="size-4 text-primary" />
                Update NSE Market Pulse CSV Snapshot (6 Official Feeds)
              </CardTitle>
              <CardDescription className="mt-1 text-xs">
                Upload fresh official NSE India CSV exports (NIFTY 50 Market Watch, Pre-Open Book,
                Top Gainers/Losers, 52W High/Low) to update <code>/command-center</code>,{" "}
                <code>/markets</code>, and <code>/execution</code>. Stored as{" "}
                <code>CSV_IMPORTED</code>.
              </CardDescription>
            </div>
            <Button variant="outline" size="xs" asChild>
              <Link href="/markets#nse-pulse">
                View Pulse
                <ArrowUpRight className="size-3.5" />
              </Link>
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {pulseSnapshot && (
            <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-surface-2 px-3 py-2 text-xs">
              <StatusBadge label={`NSE · ${pulseSnapshot.data_classification}`} tone="info" dot />
              <span className="text-muted-foreground tabular-nums">
                <strong className="text-foreground">{pulseSnapshot.summary.nifty50_count ?? 0}</strong> NIFTY 50 ·{" "}
                <strong className="text-foreground">{pulseSnapshot.summary.preopen_count ?? 0}</strong> Pre-Open ·{" "}
                <strong className="text-foreground">{pulseSnapshot.summary.high_52w_count}</strong> 52W Highs ·{" "}
                <strong className="text-foreground">{pulseSnapshot.summary.low_52w_count}</strong> 52W Lows ·{" "}
                <strong className="text-foreground">{pulseSnapshot.top_gainers.length}</strong> Gainers ·{" "}
                <strong className="text-foreground">{pulseSnapshot.top_losers.length}</strong> Losers · as of{" "}
                <strong className="text-foreground">{pulseSnapshot.as_of}</strong>
              </span>
            </div>
          )}

          <form onSubmit={handlePulseUpload} className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <div className="min-w-0 space-y-1 sm:col-span-4">
              <Label htmlFor="pulse-feed-type" className="text-xs">Feed Type</Label>
              <Select
                value={pulseFeedType}
                onValueChange={(v) =>
                  setPulseFeedType(
                    v as "gainers" | "losers" | "52w_high" | "52w_low" | "nifty50" | "preopen",
                  )
                }
              >
                <SelectTrigger id="pulse-feed-type" className="h-8 w-full min-w-0 bg-surface-2 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="nifty50">NIFTY 50 Market Watch</SelectItem>
                  <SelectItem value="preopen">Pre-Open Book (NIFTY 50)</SelectItem>
                  <SelectItem value="gainers">Top Gainers</SelectItem>
                  <SelectItem value="losers">Top Losers</SelectItem>
                  <SelectItem value="52w_high">52-Week Highs</SelectItem>
                  <SelectItem value="52w_low">52-Week Lows</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="min-w-0 space-y-1 sm:col-span-5">
              <Label htmlFor="pulse-csv-file" className="text-xs">NSE Market Pulse CSV</Label>
              <Input
                id="pulse-csv-file"
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => setPulseFile(e.target.files?.[0] ?? null)}
                className="h-8 w-full min-w-0 bg-surface-2 text-xs"
              />
            </div>

            <div className="flex items-end sm:col-span-3">
              <Button
                type="submit"
                size="sm"
                className="w-full"
                disabled={!pulseFile || pulseUploading || offline}
              >
                <Upload className="size-3.5" />
                {pulseUploading ? "Updating..." : "Upload Snapshot"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Validated CSV Historical Dataset Importer */}
      <Card className="border-border bg-card">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-sm font-semibold">
            <Upload className="size-4 text-primary" />
            Import Single-Instrument OHLCV CSV Dataset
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
                <SelectTrigger aria-label="CSV import instrument" className="h-8 bg-surface-2 text-xs">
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
                <SelectTrigger aria-label="CSV import timeframe" className="h-8 bg-surface-2 text-xs">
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
              <Label htmlFor="ds-ohlcv-file" className="text-xs">CSV File</Label>
              <Input
                id="ds-ohlcv-file"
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
