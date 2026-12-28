import { RISK_FREE_RATE, TRADING_DAYS_PER_YEAR } from "@/constants/app";
import { daysBetween } from "@/lib/dates";
import type { MonthlyReturn } from "@/types";

/**
 * Descriptive statistics over (simulated) value series.
 *
 * These helpers summarise the fictional demo series that ship with the
 * prototype. They are NOT a backtesting engine and are not applied to real
 * market data.
 */

export function simpleReturns(values: number[]): number[] {
  const out: number[] = [];
  for (let i = 1; i < values.length; i++) out.push(values[i] / values[i - 1] - 1);
  return out;
}

export function mean(values: number[]): number {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
}

export function stdev(values: number[]): number {
  if (values.length < 2) return 0;
  const m = mean(values);
  return Math.sqrt(values.reduce((acc, v) => acc + (v - m) ** 2, 0) / (values.length - 1));
}

export function annualizedVolatility(returns: number[]): number {
  return stdev(returns) * Math.sqrt(TRADING_DAYS_PER_YEAR);
}

export function cagr(start: number, end: number, startDate: string, endDate: string): number {
  const years = Math.max(daysBetween(startDate, endDate) / 365.25, 1 / 365);
  return (end / start) ** (1 / years) - 1;
}

export function sharpeRatio(returns: number[], rf = RISK_FREE_RATE): number {
  const vol = annualizedVolatility(returns);
  if (vol === 0) return 0;
  const annReturn = mean(returns) * TRADING_DAYS_PER_YEAR;
  return (annReturn - rf) / vol;
}

export function sortinoRatio(returns: number[], rf = RISK_FREE_RATE): number {
  const downside = returns.filter((r) => r < 0);
  const dd = Math.sqrt(downside.reduce((a, r) => a + r * r, 0) / Math.max(returns.length, 1)) * Math.sqrt(TRADING_DAYS_PER_YEAR);
  if (dd === 0) return 0;
  return (mean(returns) * TRADING_DAYS_PER_YEAR - rf) / dd;
}

export function drawdownSeries(values: number[]): number[] {
  let peak = -Infinity;
  return values.map((v) => {
    peak = Math.max(peak, v);
    return v / peak - 1;
  });
}

export function maxDrawdown(values: number[]): number {
  return Math.min(0, ...drawdownSeries(values));
}

/** Historical Value-at-Risk (positive number = loss fraction). */
export function historicalVaR(returns: number[], confidence = 0.95): number {
  if (!returns.length) return 0;
  const sorted = [...returns].sort((a, b) => a - b);
  const idx = Math.floor((1 - confidence) * sorted.length);
  return -sorted[Math.max(0, idx)];
}

/** Conditional VaR / Expected Shortfall (positive number = loss fraction). */
export function conditionalVaR(returns: number[], confidence = 0.95): number {
  if (!returns.length) return 0;
  const sorted = [...returns].sort((a, b) => a - b);
  const cutoff = Math.max(1, Math.floor((1 - confidence) * sorted.length));
  return -mean(sorted.slice(0, cutoff));
}

export function covariance(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  if (n < 2) return 0;
  const ma = mean(a.slice(0, n));
  const mb = mean(b.slice(0, n));
  let acc = 0;
  for (let i = 0; i < n; i++) acc += (a[i] - ma) * (b[i] - mb);
  return acc / (n - 1);
}

export function beta(asset: number[], benchmark: number[]): number {
  const v = stdev(benchmark) ** 2;
  return v === 0 ? 0 : covariance(asset, benchmark) / v;
}

export function correlation(a: number[], b: number[]): number {
  const sa = stdev(a);
  const sb = stdev(b);
  return sa === 0 || sb === 0 ? 0 : covariance(a, b) / (sa * sb);
}

/** Calendar-month returns from a dated value series. */
export function monthlyReturns(points: { date: string; value: number }[]): MonthlyReturn[] {
  const out: MonthlyReturn[] = [];
  let prevClose: number | null = null;
  let currentKey = "";
  let lastValue = 0;
  let lastYear = 0;
  let lastMonth = 0;
  points.forEach((p, i) => {
    const key = p.date.slice(0, 7);
    if (key !== currentKey) {
      if (currentKey) {
        const base: number = prevClose ?? points[0].value;
        out.push({ year: lastYear, month: lastMonth, value: lastValue / base - 1 });
        prevClose = lastValue;
      } else {
        prevClose = p.value;
      }
      currentKey = key;
    }
    lastValue = p.value;
    lastYear = Number(p.date.slice(0, 4));
    lastMonth = Number(p.date.slice(5, 7)) - 1;
    if (i === points.length - 1) {
      out.push({ year: lastYear, month: lastMonth, value: lastValue / (prevClose ?? p.value) - 1 });
    }
  });
  return out;
}

export function annualReturns(points: { date: string; value: number }[]): { year: number; value: number }[] {
  const byYear = new Map<number, { first: number; last: number }>();
  let prevYearClose: number | null = null;
  let prevYear: number | null = null;
  for (const p of points) {
    const y = Number(p.date.slice(0, 4));
    if (y !== prevYear) {
      if (prevYear !== null) prevYearClose = byYear.get(prevYear)!.last;
      byYear.set(y, { first: prevYearClose ?? p.value, last: p.value });
      prevYear = y;
    } else {
      byYear.get(y)!.last = p.value;
    }
  }
  return [...byYear.entries()].map(([year, v]) => ({ year, value: v.last / v.first - 1 }));
}

/** Herfindahl–Hirschman index of weights (0–1). */
export function herfindahl(weights: number[]): number {
  return weights.reduce((acc, w) => acc + w * w, 0);
}
