"use client";

import * as React from "react";
import { Award, Play, Trophy } from "lucide-react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";

import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { quantEdgeApi, type BacktestCompareResponse } from "@/lib/api-client";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";

const STRATEGY_COLORS: Record<string, string> = {
  ema_crossover: "#55D6C2",
  rsi_mean_reversion: "#7194FF",
  macd_momentum: "#32C48D",
  donchian_breakout: "#E9B45B",
  bollinger_reversal: "#EF6464",
};

interface StrategyCompareArenaProps {
  instrumentId: string;
  providerId: string;
  startDate: string;
  endDate: string;
  initialCapital: number;
  slippageBps: number;
  onInspectStrategy?: (strategyKey: string) => void;
}

export function StrategyCompareArena({
  instrumentId,
  providerId,
  startDate,
  endDate,
  initialCapital,
  slippageBps,
  onInspectStrategy,
}: StrategyCompareArenaProps) {
  const [busy, setBusy] = React.useState(false);
  const [result, setResult] = React.useState<BacktestCompareResponse | null>(null);

  const runComparison = React.useCallback(async () => {
    setBusy(true);
    try {
      const res = await quantEdgeApi.compareBacktests({
        instrument_id: instrumentId,
        provider_id: providerId,
        start_date: startDate,
        end_date: endDate,
        initial_capital: initialCapital,
        slippage_bps: slippageBps,
      });
      setResult(res);
      toast.success(`Ranked ${res.leaderboard.length} strategies on ${instrumentId}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Strategy comparison failed");
    } finally {
      setBusy(false);
    }
  }, [instrumentId, providerId, startDate, endDate, initialCapital, slippageBps]);

  return (
    <Card className="border-border bg-card">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <Trophy className="size-4 text-primary" />
              Strategy Comparison Arena (5 Strategies Head-to-Head)
            </CardTitle>
            <CardDescription className="text-xs">
              Simultaneously tests EMA, RSI, MACD, Donchian &amp; Bollinger on{" "}
              <strong className="text-foreground">{instrumentId}</strong> ({startDate} → {endDate}) with
              Indian statutory charges
            </CardDescription>
          </div>
          <Button
            type="button"
            size="sm"
            disabled={busy}
            onClick={() => void runComparison()}
          >
            <Play className="size-3.5" />
            {busy ? "Comparing 5 Strategies..." : "Run 5-Strategy Arena"}
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-4 text-xs">
        {!result && !busy && (
          <div className="rounded-md border border-dashed border-border bg-surface-2/30 px-4 py-8 text-center text-muted-foreground">
            Click <strong>Run 5-Strategy Arena</strong> to overlay all 5 built-in strategies on the
            exact same OHLCV bars and rank them by Sharpe ratio.
          </div>
        )}

        {result && (
          <>
            {/* Winner Banner */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-primary/40 bg-primary/10 px-3.5 py-2.5">
              <div className="flex items-start gap-2.5">
                <Award className="mt-0.5 size-4 shrink-0 text-primary" />
                <div>
                  <div className="flex flex-wrap items-center gap-2 font-semibold text-foreground">
                    <span>#1 Winner: {result.winner.strategy_name}</span>
                    <StatusBadge
                      label={
                        result.data_source_type === "IMPORTED"
                          ? "REAL NSE CSV"
                          : result.data_source_type === "DELAYED"
                            ? "YAHOO DELAYED"
                            : "SIMULATED"
                      }
                      tone={
                        result.data_source_type === "IMPORTED"
                          ? "positive"
                          : result.data_source_type === "DELAYED"
                            ? "info"
                            : "warning"
                      }
                    />
                  </div>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">{result.winner.summary}</p>
                </div>
              </div>
              {onInspectStrategy && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-[11px]"
                  onClick={() => onInspectStrategy(result.winner.strategy_key)}
                >
                  Inspect Winner
                </Button>
              )}
            </div>

            {/* Multi-line Equity Overlay Chart */}
            <div className="h-[300px] w-full rounded-lg border border-border/70 bg-surface/50 p-3">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={result.equity_series}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#28364A" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tick={{ fill: "#718096", fontSize: 10 }}
                    minTickGap={36}
                  />
                  <YAxis
                    tick={{ fill: "#718096", fontSize: 10 }}
                    width={72}
                    tickFormatter={(v) => `₹${(Number(v) / 100000).toFixed(1)}L`}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0D1726",
                      borderColor: "#28364A",
                      borderRadius: "8px",
                      fontSize: "11px",
                    }}
                    formatter={(value) => formatMoney(Number(value), { decimals: 0 })}
                  />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  {result.leaderboard.map((row) => (
                    <Line
                      key={row.strategy_key}
                      type="monotone"
                      dataKey={row.strategy_key}
                      name={row.strategy_name}
                      stroke={STRATEGY_COLORS[row.strategy_key] ?? "#55D6C2"}
                      strokeWidth={row.rank === 1 ? 2.5 : 1.5}
                      dot={false}
                      isAnimationActive={false}
                    />
                  ))}
                  <Line
                    type="monotone"
                    dataKey="benchmark"
                    name="NIFTY 50 Benchmark"
                    stroke="#718096"
                    strokeWidth={1.2}
                    strokeDasharray="4 4"
                    dot={false}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>

            {/* Ranked Leaderboard Table */}
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-left text-xs">
                <thead className="bg-surface-2 text-[10px] font-semibold text-subtle uppercase">
                  <tr>
                    <th className="px-3 py-2">Rank</th>
                    <th className="px-3 py-2">Strategy</th>
                    <th className="px-3 py-2 text-right">Return</th>
                    <th className="px-3 py-2 text-right">Sharpe</th>
                    <th className="px-3 py-2 text-right">Sortino</th>
                    <th className="px-3 py-2 text-right">Max DD</th>
                    <th className="px-3 py-2 text-right">Win Rate</th>
                    <th className="px-3 py-2 text-right">Trades</th>
                    <th className="px-3 py-2 text-right">Final Equity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50 num">
                  {result.leaderboard.map((row) => (
                    <tr
                      key={row.strategy_key}
                      className={cn(
                        "transition-colors hover:bg-surface-2/50",
                        row.rank === 1 && "bg-primary/5",
                      )}
                    >
                      <td className="px-3 py-2 font-mono font-semibold text-foreground">
                        #{row.rank}
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2">
                          <span
                            className="size-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: STRATEGY_COLORS[row.strategy_key] ?? "#55D6C2" }}
                          />
                          <span className="font-semibold text-foreground">{row.strategy_name}</span>
                        </div>
                      </td>
                      <td
                        className={cn(
                          "px-3 py-2 text-right font-semibold",
                          row.total_return_pct >= 0 ? "text-positive" : "text-negative",
                        )}
                      >
                        {row.total_return_pct >= 0 ? "+" : ""}
                        {row.total_return_pct.toFixed(2)}%
                      </td>
                      <td className="px-3 py-2 text-right font-semibold text-foreground">
                        {row.sharpe_ratio.toFixed(2)}
                      </td>
                      <td className="px-3 py-2 text-right text-muted-foreground">
                        {row.sortino_ratio.toFixed(2)}
                      </td>
                      <td className="px-3 py-2 text-right text-negative">
                        {row.max_drawdown_pct.toFixed(2)}%
                      </td>
                      <td className="px-3 py-2 text-right text-foreground">
                        {row.win_rate_pct.toFixed(1)}%
                      </td>
                      <td className="px-3 py-2 text-right text-muted-foreground">
                        {row.total_trades}
                      </td>
                      <td className="px-3 py-2 text-right font-medium text-foreground">
                        {formatMoney(row.final_equity, { decimals: 0 })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
