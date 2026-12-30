"use client";

import * as React from "react";
import { ShieldAlert, ShieldCheck, SlidersHorizontal, TrendingDown } from "lucide-react";
import { toast } from "sonner";

import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Slider } from "@/components/ui/slider";
import { quantEdgeApi, type PortfolioStressResponse } from "@/lib/api-client";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";

const PRESETS = [
  { id: "nifty_crash_5", label: "-5% Correction" },
  { id: "black_swan_10", label: "-10% Black Swan" },
  { id: "tail_crash_20", label: "-20% Tail Crash" },
  { id: "banking_shock_8", label: "Banking -8%" },
  { id: "it_shock_7", label: "IT -7%" },
  { id: "vol_spike", label: "2× Vol Spike" },
  { id: "rally_6", label: "+6% Rally" },
];

interface StressTestPanelProps {
  refreshToken: number;
  offline?: boolean;
}

export function StressTestPanel({ refreshToken, offline }: StressTestPanelProps) {
  const [scenario, setScenario] = React.useState("black_swan_10");
  const [customShock, setCustomShock] = React.useState(-10);
  const [busy, setBusy] = React.useState(false);
  const [result, setResult] = React.useState<PortfolioStressResponse | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const runStress = React.useCallback(
    async (scn: string, shockOverride?: number) => {
      if (offline) return;
      setBusy(true);
      setError(null);
      try {
        const res = await quantEdgeApi.runPortfolioStressTest({
          scenario: scn,
          market_shock_pct: shockOverride,
        });
        setResult(res);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Stress test failed";
        setError(msg);
        toast.error(msg);
      } finally {
        setBusy(false);
      }
    },
    [offline],
  );

  React.useEffect(() => {
    if (offline) return;
    let active = true;
    quantEdgeApi
      .runPortfolioStressTest({ scenario: "black_swan_10" })
      .then((res) => {
        if (!active) return;
        setResult(res);
        setError(null);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Could not load stress test.");
      });
    return () => {
      active = false;
    };
  }, [offline, refreshToken]);

  const handlePresetClick = (id: string) => {
    setScenario(id);
    void runStress(id);
  };

  const handleCustomRun = () => {
    setScenario("custom");
    void runStress("custom", customShock);
  };

  const isBreach = result?.status === "BREACH";

  return (
    <Card className="border-border bg-card">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <TrendingDown className="size-4 text-warning" />
              Portfolio What-If Stress Test &amp; Shock Simulator
            </CardTitle>
            <CardDescription className="text-xs">
              Beta-adjusted NSE sector shock engine tested against your live ₹10L paper holdings and risk guardrails
            </CardDescription>
          </div>
          {result && (
            <StatusBadge
              label={isBreach ? "LIMIT BREACH" : "GUARDRAILS PASS"}
              tone={isBreach ? "negative" : "positive"}
              dot
            />
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-4 text-xs">
        {(offline || error) && (
          <div className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-[11px] text-warning">
            {offline
              ? "Backend offline — reconnect to run portfolio stress tests against your live ₹10L ledger."
              : `Stress test error: ${error}`}
          </div>
        )}

        {/* Preset Shock Buttons */}
        <div className="flex flex-wrap items-center gap-1.5">
          {PRESETS.map((p) => (
            <Button
              key={p.id}
              type="button"
              size="sm"
              aria-pressed={scenario === p.id}
              variant={scenario === p.id ? "default" : "outline"}
              className="h-7 px-2.5 text-[11px]"
              disabled={busy || offline}
              onClick={() => handlePresetClick(p.id)}
            >
              {p.label}
            </Button>
          ))}
        </div>

        {/* Custom Shock Slider */}
        <div className="flex flex-wrap items-center gap-4 rounded-md border border-border/70 bg-surface-2/40 px-3.5 py-2.5">
          <div className="flex items-center gap-1.5 text-muted-foreground">
            <SlidersHorizontal className="size-3.5 text-primary" />
            <span className="font-medium text-foreground">Custom Market Shock:</span>
            <span
              className={cn(
                "w-14 font-mono font-semibold num",
                customShock >= 0 ? "text-positive" : "text-negative",
              )}
            >
              {customShock >= 0 ? "+" : ""}
              {customShock.toFixed(1)}%
            </span>
          </div>
          <div className="min-w-[160px] flex-1">
            <Slider
              aria-label="Custom market shock percentage"
              value={[customShock]}
              min={-25}
              max={15}
              step={0.5}
              onValueChange={([v]) => setCustomShock(v)}
            />
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 text-[11px]"
            disabled={busy || offline}
            onClick={handleCustomRun}
          >
            {busy ? "Simulating..." : "Apply Shock"}
          </Button>
        </div>

        {result && (
          <div className="space-y-4">
            {/* KPI Summary Row */}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 num">
              <div className="rounded-md border border-border/60 bg-surface-2/40 p-2.5">
                <div className="text-[10px] text-subtle uppercase">Projected Equity</div>
                <div className="mt-1 text-base font-semibold text-foreground">
                  {formatMoney(result.projected_equity, { decimals: 2 })}
                </div>
                <div className="text-[10px] text-subtle">
                  from {formatMoney(result.current_equity, { decimals: 0 })}
                </div>
              </div>
              <div className="rounded-md border border-border/60 bg-surface-2/40 p-2.5">
                <div className="text-[10px] text-subtle uppercase">Simulated P&amp;L</div>
                <div
                  className={cn(
                    "mt-1 text-base font-semibold",
                    result.total_pnl_impact >= 0 ? "text-positive" : "text-negative",
                  )}
                >
                  {formatMoney(result.total_pnl_impact, { decimals: 2, signed: true })}
                </div>
                <div className="text-[10px] text-subtle">
                  {result.portfolio_impact_pct >= 0 ? "+" : ""}
                  {result.portfolio_impact_pct.toFixed(2)}% portfolio
                </div>
              </div>
              <div className="rounded-md border border-border/60 bg-surface-2/40 p-2.5">
                <div className="text-[10px] text-subtle uppercase">Implied Drawdown</div>
                <div className="mt-1 text-base font-semibold text-foreground">
                  {result.implied_drawdown_pct.toFixed(2)}%
                </div>
                <div className="text-[10px] text-subtle">
                  Drop from equity · Limit {result.risk_limits.max_drawdown_pct.toFixed(1)}%
                </div>
              </div>
              <div className="rounded-md border border-border/60 bg-surface-2/40 p-2.5">
                <div className="text-[10px] text-subtle uppercase">Cash Cushion</div>
                <div className="mt-1 text-base font-semibold text-primary">
                  {result.cash_buffer_pct.toFixed(1)}%
                </div>
                <div className="text-[10px] text-subtle">
                  {formatMoney(result.cash_buffer, { decimals: 0 })} safe from shock
                </div>
              </div>
            </div>

            {result.risk_breaches.length > 0 && (
              <div className="flex items-start gap-2 rounded-md border border-negative/40 bg-negative/10 p-2.5 text-[11px] text-negative">
                <ShieldAlert className="mt-0.5 size-3.5 shrink-0" />
                <div className="space-y-0.5">
                  {result.risk_breaches.map((b) => (
                    <div key={b}>{b}</div>
                  ))}
                </div>
              </div>
            )}

            {result.risk_breaches.length === 0 && (
              <div className="flex items-center gap-2 rounded-md border border-positive/30 bg-positive/5 px-3 py-2 text-[11px] text-positive">
                <ShieldCheck className="size-3.5 shrink-0" />
                <span>
                  Scenario <strong>{result.label}</strong> remains inside your daily loss (
                  {result.risk_limits.max_daily_loss_pct.toFixed(1)}%) and max drawdown (
                  {result.risk_limits.max_drawdown_pct.toFixed(1)}%) limits.
                </span>
              </div>
            )}

            {/* Holding Impact Table + 5-Scenario Matrix */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="overflow-x-auto rounded-lg border border-border lg:col-span-7">
                <table className="w-full text-left text-xs">
                  <thead className="bg-surface-2 text-[10px] font-semibold text-subtle uppercase">
                    <tr>
                      <th className="px-3 py-2">Holding</th>
                      <th className="px-3 py-2" title="Beta (β) measures how much a stock moves vs NIFTY 50 — e.g. β1.2 moves ~1.2× the index">
                        Sector / β
                      </th>
                      <th className="px-3 py-2 text-right">Shock %</th>
                      <th className="px-3 py-2 text-right">Shocked Price</th>
                      <th className="px-3 py-2 text-right">P&amp;L Impact (₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50 num">
                    {result.holdings.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-3 py-5 text-center text-muted-foreground">
                          No open holdings to stress test. Click{" "}
                          <strong>Load Full Demo Suite</strong> above to populate 4 NSE leaders.
                        </td>
                      </tr>
                    ) : (
                      result.holdings.map((h) => (
                        <tr key={h.instrument_id} className="hover:bg-surface-2/40">
                          <td className="px-3 py-2 font-semibold text-foreground">
                            {h.symbol}
                            <span className="ml-1.5 text-[10px] font-normal text-subtle">
                              {h.quantity} qty
                            </span>
                          </td>
                          <td className="px-3 py-2 text-muted-foreground">
                            {h.sector}{" "}
                            <span className="font-mono text-[10px] text-subtle">
                              β{h.beta.toFixed(2)}
                            </span>
                          </td>
                          <td
                            className={cn(
                              "px-3 py-2 text-right font-medium",
                              h.effective_shock_pct >= 0 ? "text-positive" : "text-negative",
                            )}
                          >
                            {h.effective_shock_pct >= 0 ? "+" : ""}
                            {h.effective_shock_pct.toFixed(2)}%
                          </td>
                          <td className="px-3 py-2 text-right text-foreground">
                            ₹{h.shocked_price.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </td>
                          <td
                            className={cn(
                              "px-3 py-2 text-right font-semibold",
                              h.pnl_impact >= 0 ? "text-positive" : "text-negative",
                            )}
                          >
                            {formatMoney(h.pnl_impact, { decimals: 2, signed: true })}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <div className="overflow-x-auto rounded-lg border border-border lg:col-span-5">
                <table className="w-full text-left text-xs">
                  <thead className="bg-surface-2 text-[10px] font-semibold text-subtle uppercase">
                    <tr>
                      <th className="px-3 py-2">Scenario Matrix</th>
                      <th className="px-3 py-2 text-right">Impact</th>
                      <th className="px-3 py-2 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50 num">
                    {result.preset_matrix.map((m) => (
                      <tr
                        key={m.scenario}
                        tabIndex={0}
                        role="button"
                        onClick={() => handlePresetClick(m.scenario)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            handlePresetClick(m.scenario);
                          }
                        }}
                        className={cn(
                          "cursor-pointer transition-colors hover:bg-surface-2/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                          scenario === m.scenario && "bg-surface-2/50",
                        )}
                      >
                        <td className="px-3 py-2 font-medium text-foreground">{m.label}</td>
                        <td
                          className={cn(
                            "px-3 py-2 text-right font-semibold",
                            m.total_pnl_impact >= 0 ? "text-positive" : "text-negative",
                          )}
                        >
                          {formatMoney(m.total_pnl_impact, { decimals: 0, signed: true })} (
                          {m.portfolio_impact_pct >= 0 ? "+" : ""}
                          {m.portfolio_impact_pct.toFixed(2)}%)
                        </td>
                        <td className="px-3 py-2 text-right">
                          <span
                            className={cn(
                              "rounded px-1.5 py-0.5 text-[10px] font-semibold",
                              m.status === "PASS"
                                ? "bg-positive/15 text-positive"
                                : "bg-negative/15 text-negative",
                            )}
                          >
                            {m.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <p className="text-[11px] text-subtle">{result.note}</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
