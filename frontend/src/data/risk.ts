import { getPriceHistory } from "@/data/market";
import { PORTFOLIO_EQUITY_CURVE, PORTFOLIO_SUMMARY, POSITIONS } from "@/data/portfolio";
import {
  annualizedVolatility,
  beta,
  conditionalVaR,
  correlation,
  drawdownSeries,
  herfindahl,
  historicalVaR,
  maxDrawdown,
  sharpeRatio,
  simpleReturns,
  sortinoRatio,
} from "@/lib/analytics";

/**
 * Portfolio risk analytics (DEMO) — derived from PORTFOLIO_EQUITY_CURVE and POSITIONS.
 */

const equityValues = PORTFOLIO_EQUITY_CURVE.map((p) => p.equity);
const benchValues = PORTFOLIO_EQUITY_CURVE.map((p) => p.benchmark);
const eqReturns = simpleReturns(equityValues);
const benchReturns = simpleReturns(benchValues);
const ddSeries = drawdownSeries(equityValues);

export const PORTFOLIO_RISK_METRICS = {
  volatility: annualizedVolatility(eqReturns),
  benchmarkVolatility: annualizedVolatility(benchReturns),
  maxDrawdown: maxDrawdown(equityValues),
  currentDrawdown: ddSeries[ddSeries.length - 1] ?? 0,
  sharpe: sharpeRatio(eqReturns),
  sortino: sortinoRatio(eqReturns),
  var95: historicalVaR(eqReturns, 0.95),
  cvar95: conditionalVaR(eqReturns, 0.95),
  var99: historicalVaR(eqReturns, 0.99),
  cvar99: conditionalVaR(eqReturns, 0.99),
  var95Inr: historicalVaR(eqReturns, 0.95) * PORTFOLIO_SUMMARY.totalValue,
  cvar95Inr: conditionalVaR(eqReturns, 0.95) * PORTFOLIO_SUMMARY.totalValue,
  beta: beta(eqReturns, benchReturns),
  hhi: herfindahl(POSITIONS.map((p) => p.weight)),
  top3Weight: POSITIONS.slice(0, 3).reduce((a, p) => a + p.weight, 0),
  top5Weight: POSITIONS.slice(0, 5).reduce((a, p) => a + p.weight, 0),
};

export const PORTFOLIO_DRAWDOWN_CURVE = PORTFOLIO_EQUITY_CURVE.map((p, i) => ({
  date: p.date,
  drawdown: ddSeries[i] ?? 0,
}));

export const CORRELATION_SYMBOLS = [
  "RELIANCE",
  "HDFCBANK",
  "INFY",
  "TCS",
  "NIFTYBEES",
  "ICICIBANK",
  "LT",
  "GOLDBEES",
];

export interface CorrelationCell {
  row: string;
  col: string;
  value: number;
}

export const CORRELATION_MATRIX: { symbols: string[]; matrix: number[][] } = (() => {
  const returnsBySymbol = CORRELATION_SYMBOLS.map((sym) =>
    simpleReturns(getPriceHistory(sym).map((p) => p.value)),
  );
  const matrix = CORRELATION_SYMBOLS.map((_, i) =>
    CORRELATION_SYMBOLS.map((__, j) =>
      i === j ? 1 : correlation(returnsBySymbol[i], returnsBySymbol[j]),
    ),
  );
  return { symbols: CORRELATION_SYMBOLS, matrix };
})();

/** Risk contribution by position (weight × realised volatility, normalised to 100%). */
export const RISK_CONTRIBUTIONS = (() => {
  const raw = POSITIONS.map((p) => {
    const rets = simpleReturns(getPriceHistory(p.symbol).map((pt) => pt.value));
    const vol = annualizedVolatility(rets);
    return {
      symbol: p.symbol,
      displaySymbol: p.displaySymbol,
      name: p.name,
      sector: p.sector,
      weight: p.weight,
      volatility: vol,
      rawRisk: p.weight * vol,
    };
  });
  const total = raw.reduce((a, r) => a + r.rawRisk, 0) || 1;
  return raw
    .map((r) => ({ ...r, riskContribution: r.rawRisk / total }))
    .sort((a, b) => b.riskContribution - a.riskContribution);
})();
