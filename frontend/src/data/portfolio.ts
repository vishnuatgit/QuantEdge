import { DEMO_AS_OF } from "@/constants/app";
import { getInstrument, getPriceHistory, requireInstrument, TRADING_DATES, USD_INR } from "@/data/market";
import { POSITION_DEFINITIONS, REALIZED_PNL, STARTING_CAPITAL } from "@/data/mock/positions";
import { STRATEGIES } from "@/data/mock/strategies";
import { bridgeSeries } from "@/lib/random";
import type { AllocationSlice, ChartPeriod, EquityPoint, PortfolioSummary, Position } from "@/types";

/**
 * Portfolio calculation layer (DEMO).
 *
 * Every portfolio KPI, allocation chart, equity curve and position table
 * derives from POSITION_DEFINITIONS + INSTRUMENTS so totals always reconcile.
 */

const STRATEGY_MAP = new Map(STRATEGIES.map((s) => [s.id, s]));

function toBase(amount: number, currency: "INR" | "USD"): number {
  return currency === "USD" ? amount * USD_INR : amount;
}

const rawPositions = POSITION_DEFINITIONS.map((def) => {
  const inst = requireInstrument(def.symbol);
  const strategy = STRATEGY_MAP.get(def.strategyId);
  const marketValueLocal = def.quantity * inst.price;
  const costBasisLocal = def.quantity * def.avgEntry;
  const marketValue = toBase(marketValueLocal, inst.currency);
  const costBasis = toBase(costBasisLocal, inst.currency);
  const unrealizedPnl = marketValue - costBasis;
  const unrealizedPnlPct = costBasis > 0 ? unrealizedPnl / costBasis : 0;
  const dayPnl = toBase(def.quantity * inst.change, inst.currency);
  return {
    id: def.id,
    symbol: inst.symbol,
    displaySymbol: inst.displaySymbol,
    name: inst.name,
    assetClass: inst.assetClass,
    sector: inst.sector,
    currency: inst.currency,
    quantity: def.quantity,
    avgEntry: def.avgEntry,
    currentPrice: inst.price,
    marketValueLocal,
    marketValue,
    costBasis,
    unrealizedPnl,
    unrealizedPnlPct,
    dayPnl,
    weight: 0,
    strategyId: def.strategyId,
    strategyName: strategy?.name ?? "Discretionary",
    openedAt: def.openedAt,
  } satisfies Position;
});

const totalMarketValue = rawPositions.reduce((a, p) => a + p.marketValue, 0);
const totalCostBasis = rawPositions.reduce((a, p) => a + p.costBasis, 0);
const totalUnrealizedPnl = rawPositions.reduce((a, p) => a + p.unrealizedPnl, 0);
const totalDayPnl = rawPositions.reduce((a, p) => a + p.dayPnl, 0);

// Cash = Starting Capital + Realized P&L - Cost Basis of Open Positions
const availableCapital = Math.max(0, STARTING_CAPITAL + REALIZED_PNL - totalCostBasis);
const totalValue = totalMarketValue + availableCapital;
const totalPnl = REALIZED_PNL + totalUnrealizedPnl;
const prevTotalValue = totalValue - totalDayPnl;

export const POSITIONS: Position[] = rawPositions
  .map((p) => ({ ...p, weight: totalValue > 0 ? p.marketValue / totalValue : 0 }))
  .sort((a, b) => b.marketValue - a.marketValue);

export const PORTFOLIO_SUMMARY: PortfolioSummary = {
  baseCurrency: "INR",
  startingCapital: STARTING_CAPITAL,
  totalValue,
  investedCapital: totalCostBasis,
  marketValue: totalMarketValue,
  availableCapital,
  realizedPnl: REALIZED_PNL,
  unrealizedPnl: totalUnrealizedPnl,
  totalPnl,
  totalReturnPct: totalPnl / STARTING_CAPITAL,
  dayPnl: totalDayPnl,
  dayPnlPct: prevTotalValue > 0 ? totalDayPnl / prevTotalValue : 0,
  positionsCount: POSITIONS.length,
  activeStrategies: STRATEGIES.filter((s) => s.status === "active").length,
  usdInr: USD_INR,
};

const ALLOCATION_COLORS = [
  "#54d6c4",
  "#7194ff",
  "#e8b45b",
  "#b48cf2",
  "#31c48d",
  "#5fb7e5",
  "#f16c75",
  "#8796ab",
];

export const ASSET_ALLOCATION: AllocationSlice[] = (() => {
  const buckets = new Map<string, number>();
  const add = (key: string, val: number) => buckets.set(key, (buckets.get(key) ?? 0) + val);

  for (const p of POSITIONS) {
    if (p.assetClass === "IN_EQUITY") add("Indian Equities", p.marketValue);
    else if (p.assetClass === "US_EQUITY") add("US Equities", p.marketValue);
    else if (p.assetClass === "ETF") add("Index ETFs", p.marketValue);
    else if (p.assetClass === "CRYPTO") add("Digital Assets", p.marketValue);
    else add("Other", p.marketValue);
  }
  add("Cash & Reserves", availableCapital);

  return [...buckets.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([label, value], i) => ({
      key: label.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      label,
      value,
      weight: totalValue > 0 ? value / totalValue : 0,
      color: ALLOCATION_COLORS[i % ALLOCATION_COLORS.length],
    }));
})();

export const SECTOR_EXPOSURE: AllocationSlice[] = (() => {
  const buckets = new Map<string, number>();
  for (const p of POSITIONS) {
    buckets.set(p.sector, (buckets.get(p.sector) ?? 0) + p.marketValue);
  }
  return [...buckets.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([label, value], i) => ({
      key: label.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      label,
      value,
      weight: totalMarketValue > 0 ? value / totalMarketValue : 0,
      color: ALLOCATION_COLORS[i % ALLOCATION_COLORS.length],
    }));
})();

/**
 * Full daily equity curve from inception to DEMO_AS_OF, bridged cleanly from
 * STARTING_CAPITAL to totalValue, alongside a NIFTY 50 benchmark rebased to
 * STARTING_CAPITAL.
 */
export const PORTFOLIO_EQUITY_CURVE: EquityPoint[] = (() => {
  const nifty = getPriceHistory("NIFTY50");
  const n = TRADING_DATES.length;
  const niftyStart = nifty[0]?.value ?? 1;
  const niftyReturns: number[] = [];
  for (let i = 1; i < n; i++) {
    niftyReturns.push(Math.log(nifty[i].value / nifty[i - 1].value));
  }

  const values = bridgeSeries({
    seed: "qe-portfolio-equity-curve",
    points: n - 1,
    start: STARTING_CAPITAL,
    end: prevTotalValue,
    vol: 0.0052,
    driver: niftyReturns,
    driverBeta: 0.78,
  });
  values.push(totalValue);

  return TRADING_DATES.map((date, i) => ({
    date,
    equity: Math.round(values[i]),
    benchmark: Math.round(STARTING_CAPITAL * ((nifty[i]?.value ?? niftyStart) / niftyStart)),
  }));
})();

const INTRADAY_EQUITY_CURVE: EquityPoint[] = (() => {
  const step = 15;
  const points = 26; // 09:15 to 15:30 IST
  const eqValues = bridgeSeries({
    seed: "qe-intraday-portfolio",
    points,
    start: prevTotalValue,
    end: totalValue,
    vol: 0.0011,
  });
  const benchEnd = PORTFOLIO_EQUITY_CURVE[PORTFOLIO_EQUITY_CURVE.length - 1].benchmark;
  const benchPrev = PORTFOLIO_EQUITY_CURVE[PORTFOLIO_EQUITY_CURVE.length - 2].benchmark;
  const benchValues = bridgeSeries({
    seed: "qe-intraday-bench",
    points,
    start: benchPrev,
    end: benchEnd,
    vol: 0.001,
  });
  const t0 = new Date(`${DEMO_AS_OF}T03:45:00Z`).getTime();
  return eqValues.map((equity, i) => ({
    date: new Date(t0 + i * step * 60_000).toISOString(),
    equity: Math.round(equity),
    benchmark: Math.round(benchValues[i]),
  }));
})();

export function getPortfolioSeries(period: ChartPeriod): EquityPoint[] {
  if (period === "1D") return INTRADAY_EQUITY_CURVE;
  const daysMap: Record<Exclude<ChartPeriod, "1D">, number> = {
    "1W": 5,
    "1M": 21,
    "3M": 63,
    "6M": 126,
    "1Y": 252,
    ALL: Number.POSITIVE_INFINITY,
  };
  const days = daysMap[period];
  if (!Number.isFinite(days)) return PORTFOLIO_EQUITY_CURVE;
  return PORTFOLIO_EQUITY_CURVE.slice(-(days + 1));
}

export function getStrategyAttribution(): {
  strategyId: string;
  name: string;
  category: string;
  allocated: number;
  weight: number;
  pnl: number;
  returnPct: number;
  contributionPct: number;
}[] {
  const byStrategy = new Map<string, { allocated: number; cost: number; pnl: number }>();
  for (const p of POSITIONS) {
    const cur = byStrategy.get(p.strategyId) ?? { allocated: 0, cost: 0, pnl: 0 };
    cur.allocated += p.marketValue;
    cur.cost += p.costBasis;
    cur.pnl += p.unrealizedPnl;
    byStrategy.set(p.strategyId, cur);
  }
  return [...byStrategy.entries()]
    .map(([strategyId, v]) => {
      const s = STRATEGY_MAP.get(strategyId);
      return {
        strategyId,
        name: s?.name ?? strategyId,
        category: s?.category ?? "Systematic",
        allocated: v.allocated,
        weight: totalValue > 0 ? v.allocated / totalValue : 0,
        pnl: v.pnl,
        returnPct: v.cost > 0 ? v.pnl / v.cost : 0,
        contributionPct: STARTING_CAPITAL > 0 ? v.pnl / STARTING_CAPITAL : 0,
      };
    })
    .sort((a, b) => b.pnl - a.pnl);
}

export function getPositionBySymbol(symbol: string): Position | undefined {
  return POSITIONS.find((p) => p.symbol === symbol);
}

export function convertToDisplayCurrency(amountInr: number, currency: "INR" | "USD"): number {
  if (currency === "INR") return amountInr;
  const fx = getInstrument("USDINR")?.price ?? USD_INR;
  return amountInr / fx;
}
