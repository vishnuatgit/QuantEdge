/**
 * Deterministic pseudo-random utilities.
 *
 * All demo series in QuantEdge are generated from fixed seeds so that every
 * page, every render and every build shows exactly the same fictional numbers.
 */

export function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Mulberry32 — small, fast, good-enough PRNG for synthetic data. */
export function createRng(seed: number | string): () => number {
  let a = typeof seed === "string" ? hashString(seed) : seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Standard normal variate via Box–Muller. */
export function normal(rng: () => number): number {
  let u = 0;
  let v = 0;
  while (u === 0) u = rng();
  while (v === 0) v = rng();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

export interface BridgeOptions {
  seed: number | string;
  /** Number of points to produce (including start and end). */
  points: number;
  start: number;
  end: number;
  /** Per-step volatility of log returns. */
  vol: number;
  /** Optional mixing with a driver series (e.g. a market factor) — log increments. */
  driver?: number[];
  driverBeta?: number;
}

/**
 * Generates a random walk (geometric, Brownian-bridge corrected) that starts
 * exactly at `start` and finishes exactly at `end`. Useful for building price
 * histories that are consistent with a snapshot price.
 */
export function bridgeSeries({
  seed,
  points,
  start,
  end,
  vol,
  driver,
  driverBeta = 0,
}: BridgeOptions): number[] {
  if (points < 2) return [end];
  const rng = createRng(seed);
  const steps = points - 1;
  const increments: number[] = [];
  for (let i = 0; i < steps; i++) {
    const idio = normal(rng) * vol;
    const sys = driver && driver[i] !== undefined ? driver[i] * driverBeta : 0;
    increments.push(idio + sys);
  }
  const cumulative: number[] = [0];
  for (let i = 0; i < steps; i++) cumulative.push(cumulative[i] + increments[i]);
  const target = Math.log(end / start);
  const drift = cumulative[steps] - target;
  return cumulative.map((c, i) => start * Math.exp(c - (drift * i) / steps));
}

/** Log increments of a standard normal factor, used as a shared "market" driver. */
export function factorIncrements(seed: string, steps: number, vol: number): number[] {
  const rng = createRng(seed);
  return Array.from({ length: steps }, () => normal(rng) * vol);
}

export function round(value: number, decimals = 2): number {
  const f = 10 ** decimals;
  return Math.round(value * f) / f;
}

export function pick<T>(rng: () => number, items: readonly T[]): T {
  return items[Math.floor(rng() * items.length) % items.length];
}
