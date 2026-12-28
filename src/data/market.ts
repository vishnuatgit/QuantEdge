import { DEMO_AS_OF, PORTFOLIO_INCEPTION } from "@/constants/app";
import { FACTOR_VOL, INSTRUMENT_DEFINITIONS } from "@/data/mock/instruments";
import { businessDays } from "@/lib/dates";
import { bridgeSeries, createRng, factorIncrements, normal } from "@/lib/random";
import type { ChartPeriod, Instrument, InstrumentDefinition, MarketFactor, PricePoint } from "@/types";

/**
 * Market data access layer (DEMO).
 *
 * Builds fully-derived instrument snapshots and deterministic synthetic price
 * histories from the static instrument master. In a later phase this module is
 * the seam where a real market-data service would be plugged in.
 */

export const TRADING_DATES: string[] = businessDays(PORTFOLIO_INCEPTION, DEMO_AS_OF);

const factorCache = new Map<MarketFactor, number[]>();

export function getFactorIncrements(factor: MarketFactor): number[] {
  let series = factorCache.get(factor);
  if (!series) {
    series = factorIncrements(`qe-factor-${factor}`, TRADING_DATES.length, FACTOR_VOL[factor]);
    factorCache.set(factor, series);
  }
  return series;
}

const historyCache = new Map<string, PricePoint[]>();

function buildHistory(def: InstrumentDefinition): PricePoint[] {
  const n = TRADING_DATES.length;
  const start = def.price / (1 + def.trailingReturn);
  // Bridge to the previous close, then append the snapshot price as "today".
  const values = bridgeSeries({
    seed: `qe-history-${def.symbol}`,
    points: n - 1,
    start,
    end: def.prevClose,
    vol: def.idioVol,
    driver: getFactorIncrements(def.factor),
    driverBeta: def.beta,
  });
  values.push(def.price);
  return TRADING_DATES.map((date, i) => ({ date, value: values[i] }));
}

export function getPriceHistory(symbol: string): PricePoint[] {
  let h = historyCache.get(symbol);
  if (!h) {
    const def = INSTRUMENT_DEFINITIONS.find((d) => d.symbol === symbol);
    if (!def) return [];
    h = buildHistory(def);
    historyCache.set(symbol, h);
  }
  return h;
}

function buildInstrument(def: InstrumentDefinition): Instrument {
  const rng = createRng(`qe-ohlc-${def.symbol}`);
  const change = def.price - def.prevClose;
  const open = def.prevClose * (1 + normal(rng) * 0.0025);
  const high = Math.max(open, def.price) * (1 + Math.abs(normal(rng)) * 0.0035);
  const low = Math.min(open, def.price) * (1 - Math.abs(normal(rng)) * 0.0035);
  const history = getPriceHistory(def.symbol).slice(-252);
  const values = history.map((p) => p.value);
  return {
    ...def,
    change,
    changePct: change / def.prevClose,
    open,
    high,
    low,
    high52w: Math.max(high, ...values),
    low52w: Math.min(low, ...values),
  };
}

export const INSTRUMENTS: Instrument[] = INSTRUMENT_DEFINITIONS.map(buildInstrument);

const INSTRUMENT_MAP = new Map(INSTRUMENTS.map((i) => [i.symbol, i]));

export function getInstrument(symbol: string): Instrument | undefined {
  return INSTRUMENT_MAP.get(symbol);
}

export function requireInstrument(symbol: string): Instrument {
  const inst = INSTRUMENT_MAP.get(symbol);
  if (!inst) throw new Error(`Unknown demo instrument: ${symbol}`);
  return inst;
}

/** USD → INR conversion rate, taken from the USD/INR demo instrument. */
export const USD_INR = requireInstrument("USDINR").price;

export const PERIOD_TRADING_DAYS: Record<Exclude<ChartPeriod, "1D">, number> = {
  "1W": 5,
  "1M": 21,
  "3M": 63,
  "6M": 126,
  "1Y": 252,
  ALL: Number.POSITIVE_INFINITY,
};

export function slicePeriod<T>(points: T[], period: Exclude<ChartPeriod, "1D">): T[] {
  const days = PERIOD_TRADING_DAYS[period];
  if (!Number.isFinite(days)) return points;
  return points.slice(-(days + 1));
}

/** Percentage change over the last `tradingDays` sessions. */
export function getPeriodChange(symbol: string, tradingDays: number): number {
  const h = getPriceHistory(symbol);
  if (h.length < 2) return 0;
  const from = h[Math.max(0, h.length - 1 - tradingDays)].value;
  return h[h.length - 1].value / from - 1;
}

/** Session window (UTC) used to timestamp the synthetic intraday series. */
function sessionWindowUtc(def: InstrumentDefinition): { startUtc: string; minutes: number; step: number } {
  switch (def.venue) {
    case "NSE":
      return { startUtc: `${DEMO_AS_OF}T03:45:00Z`, minutes: 375, step: 5 }; // 09:15–15:30 IST
    case "MCX":
      return { startUtc: `${DEMO_AS_OF}T03:30:00Z`, minutes: 870, step: 15 }; // 09:00–23:30 IST
    case "US":
      return { startUtc: `${DEMO_AS_OF}T14:30:00Z`, minutes: 390, step: 5 }; // 09:30–16:00 ET
    case "CME":
      return { startUtc: `${DEMO_AS_OF}T00:00:00Z`, minutes: 1380, step: 30 };
    default:
      return { startUtc: `${DEMO_AS_OF}T00:00:00Z`, minutes: 1440, step: 30 };
  }
}

const intradayCache = new Map<string, PricePoint[]>();

export function getIntradaySeries(symbol: string): PricePoint[] {
  const cached = intradayCache.get(symbol);
  if (cached) return cached;
  const def = INSTRUMENT_DEFINITIONS.find((d) => d.symbol === symbol);
  if (!def) return [];
  const { startUtc, minutes, step } = sessionWindowUtc(def);
  const points = Math.floor(minutes / step) + 1;
  const values = bridgeSeries({
    seed: `qe-intraday-${symbol}`,
    points,
    start: def.prevClose,
    end: def.price,
    vol: Math.max(def.idioVol, 0.002) / 6,
  });
  const t0 = new Date(startUtc).getTime();
  const series = values.map((value, i) => ({ date: new Date(t0 + i * step * 60_000).toISOString(), value }));
  intradayCache.set(symbol, series);
  return series;
}

export function searchInstruments(query: string, limit = 20): Instrument[] {
  const q = query.trim().toLowerCase();
  if (!q) return INSTRUMENTS.slice(0, limit);
  return INSTRUMENTS.filter(
    (i) =>
      i.symbol.toLowerCase().includes(q) ||
      i.displaySymbol.toLowerCase().includes(q) ||
      i.name.toLowerCase().includes(q),
  ).slice(0, limit);
}
