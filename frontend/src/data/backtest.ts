import { getInstrument, getPriceHistory } from "@/data/market";
import { STRATEGIES } from "@/data/mock/strategies";
import {
  annualizedVolatility,
  cagr,
  drawdownSeries,
  maxDrawdown,
  monthlyReturns,
  sharpeRatio,
  simpleReturns,
  sortinoRatio,
} from "@/lib/analytics";
import { daysBetween } from "@/lib/dates";
import { bridgeSeries, createRng, normal, round } from "@/lib/random";
import type { BacktestConfig, BacktestResult, BacktestSeriesPoint, BacktestTrade } from "@/types";

export const DEFAULT_BACKTEST_CONFIG: BacktestConfig = {
  strategyId: "stg-momentum-breakout",
  symbol: "RELIANCE",
  startingCapital: 1_000_000,
  startDate: "2025-04-01",
  endDate: "2026-12-28",
  timeframe: "1D",
  commissionBps: 5,
  slippageBps: 4,
  benchmark: "NIFTY50",
};

/**
 * Generates deterministic DEMONSTRATION backtest results for the prototype.
 * Does NOT run real historical order simulation or live market replay.
 */
export function generateDemoBacktest(config: BacktestConfig): BacktestResult {
  const strategy = STRATEGIES.find((s) => s.id === config.strategyId) ?? STRATEGIES[0];
  const inst = getInstrument(config.symbol) ?? getInstrument("RELIANCE")!;
  const benchHistory = getPriceHistory(config.benchmark);
  const instHistory = getPriceHistory(inst.symbol);

  const filteredBench = benchHistory.filter(
    (p) => p.date >= config.startDate && p.date <= config.endDate,
  );
  const dates = (filteredBench.length >= 15 ? filteredBench : benchHistory.slice(-120)).map(
    (p) => p.date,
  );
  const n = dates.length;

  const benchMap = new Map(benchHistory.map((p) => [p.date, p.value]));
  const instMap = new Map(instHistory.map((p) => [p.date, p.value]));

  const benchStart = benchMap.get(dates[0]) ?? 1;
  const benchmarkValues = dates.map(
    (d) => config.startingCapital * ((benchMap.get(d) ?? benchStart) / benchStart),
  );

  // Cost drag adjustment (illustrative)
  const costDrag = ((config.commissionBps + config.slippageBps) / 10_000) * 18;
  const timeframeFactor =
    config.timeframe === "15m" ? 1.06 : config.timeframe === "1H" ? 1.03 : config.timeframe === "1W" ? 0.92 : 1;
  const targetReturn = Math.max(-0.35, strategy.simulatedReturn * timeframeFactor - costDrag);
  const endingEquity = config.startingCapital * (1 + targetReturn);

  const seed = `qe-bt-${config.strategyId}-${config.symbol}-${config.startDate}-${config.endDate}-${config.timeframe}-${config.commissionBps}-${config.slippageBps}`;
  const benchRets: number[] = [];
  for (let i = 1; i < n; i++) {
    benchRets.push(Math.log(benchmarkValues[i] / benchmarkValues[i - 1]));
  }

  const equityValues = bridgeSeries({
    seed,
    points: n,
    start: config.startingCapital,
    end: endingEquity,
    vol: Math.max(0.0045, Math.abs(strategy.maxDrawdown) * 0.065),
    driver: benchRets,
    driverBeta: strategy.category === "Statistical Arbitrage" ? 0.15 : 0.65,
  });

  const dd = drawdownSeries(equityValues);
  const series: BacktestSeriesPoint[] = dates.map((date, i) => ({
    date,
    equity: Math.round(equityValues[i]),
    benchmark: Math.round(benchmarkValues[i]),
    drawdown: dd[i],
  }));

  const dailyRets = simpleReturns(equityValues);
  const totalReturn = endingEquity / config.startingCapital - 1;
  const annCagr = cagr(config.startingCapital, endingEquity, dates[0], dates[n - 1]);
  const vol = annualizedVolatility(dailyRets);
  const sharpe = sharpeRatio(dailyRets);
  const sortino = sortinoRatio(dailyRets);
  const mdd = maxDrawdown(equityValues);

  // Generate consistent illustrative trade log
  const rng = createRng(`${seed}-trades`);
  const tradeCount = Math.min(48, Math.max(12, Math.round(n / 9)));
  const trades: BacktestTrade[] = [];
  let wins = 0;
  let grossProfit = 0;
  let grossLoss = 0;
  let bestTrade = -Infinity;
  let worstTrade = Infinity;
  let sumHolding = 0;

  for (let t = 0; t < tradeCount; t++) {
    const startIdx = Math.min(n - 3, Math.floor((t / tradeCount) * (n - 4)));
    const holdBars = Math.max(2, Math.min(n - 1 - startIdx, 2 + Math.floor(rng() * 9)));
    const endIdx = startIdx + holdBars;
    const entryDate = dates[startIdx];
    const exitDate = dates[endIdx];
    const entryPrice = round(instMap.get(entryDate) ?? inst.price, inst.decimals);
    const isWin = rng() < strategy.winRate;
    const magnitude = Math.abs(normal(rng)) * 0.022 + (isWin ? 0.011 : 0.008);
    const returnPct = isWin ? magnitude : -magnitude * 0.78;
    const exitPrice = round(entryPrice * (1 + returnPct), inst.decimals);
    const notional = config.startingCapital * (0.14 + rng() * 0.12);
    const quantity = Math.max(1, Math.round(notional / Math.max(entryPrice, 1)));
    const pnl = round((exitPrice - entryPrice) * quantity, 2);
    const holdingDays = Math.max(1, daysBetween(entryDate, exitDate));

    if (pnl >= 0) {
      wins++;
      grossProfit += pnl;
    } else {
      grossLoss += Math.abs(pnl);
    }
    bestTrade = Math.max(bestTrade, returnPct);
    worstTrade = Math.min(worstTrade, returnPct);
    sumHolding += holdingDays;

    trades.push({
      id: `TRD-${String(t + 1).padStart(3, "0")}`,
      side: strategy.category === "Statistical Arbitrage" && t % 3 === 0 ? "SHORT" : "LONG",
      entryDate,
      exitDate,
      entryPrice,
      exitPrice,
      quantity,
      pnl,
      returnPct,
      holdingDays,
    });
  }

  const winRate = tradeCount > 0 ? wins / tradeCount : 0;
  const profitFactor = grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? 3.5 : 0;
  const avgTradeReturn = trades.reduce((a, tr) => a + tr.returnPct, 0) / Math.max(tradeCount, 1);

  const monthly = monthlyReturns(series.map((s) => ({ date: s.date, value: s.equity })));

  return {
    config,
    metrics: {
      totalReturn,
      cagr: annCagr,
      sharpe,
      sortino,
      maxDrawdown: mdd,
      winRate,
      profitFactor,
      totalTrades: tradeCount,
      avgTradeReturn,
      avgHoldingDays: sumHolding / Math.max(tradeCount, 1),
      volatility: vol,
      calmar: mdd < 0 ? annCagr / Math.abs(mdd) : 0,
      exposure: strategy.category === "Statistical Arbitrage" ? 0.74 : 0.68,
      bestTrade: Number.isFinite(bestTrade) ? bestTrade : 0,
      worstTrade: Number.isFinite(worstTrade) ? worstTrade : 0,
    },
    series,
    trades: trades.reverse(),
    monthly,
    generatedAt: new Date().toISOString(),
  };
}
