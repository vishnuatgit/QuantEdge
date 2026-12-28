import type { Currency, NumberLocale, TimezoneOption } from "@/types";

/**
 * Centralised number / currency / date formatting.
 * Every financial figure in the UI should flow through these helpers so that
 * locale (en-IN lakh grouping vs en-US), currency and precision stay consistent.
 */

const CURRENCY_SYMBOL: Record<Currency, string> = { INR: "₹", USD: "$" };

export interface MoneyOptions {
  currency?: Currency;
  locale?: NumberLocale;
  decimals?: number;
  compact?: boolean;
  signed?: boolean;
}

function signPrefix(value: number, signed?: boolean): string {
  if (!signed) return value < 0 ? "-" : "";
  if (value > 0) return "+";
  if (value < 0) return "-";
  return "";
}

/** Compact INR uses the Indian system (L = lakh, Cr = crore). */
function compactAbs(abs: number, currency: Currency, locale: NumberLocale): string {
  if (currency === "INR" && locale === "en-IN") {
    if (abs >= 1e7) return `${(abs / 1e7).toFixed(2)} Cr`;
    if (abs >= 1e5) return `${(abs / 1e5).toFixed(2)} L`;
    if (abs >= 1e3) return `${(abs / 1e3).toFixed(1)}K`;
    return abs.toFixed(0);
  }
  if (abs >= 1e12) return `${(abs / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${(abs / 1e3).toFixed(1)}K`;
  return abs.toFixed(0);
}

export function formatMoney(value: number, options: MoneyOptions = {}): string {
  const { currency = "INR", locale = "en-IN", decimals = 2, compact = false, signed = false } = options;
  if (!Number.isFinite(value)) return "—";
  const abs = Math.abs(value);
  const symbol = CURRENCY_SYMBOL[currency];
  const body = compact
    ? compactAbs(abs, currency, locale)
    : abs.toLocaleString(locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return `${signPrefix(value, signed)}${symbol}${body}`;
}

export function formatNumber(
  value: number,
  options: { decimals?: number; locale?: NumberLocale; signed?: boolean } = {},
): string {
  const { decimals = 2, locale = "en-IN", signed = false } = options;
  if (!Number.isFinite(value)) return "—";
  const body = Math.abs(value).toLocaleString(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return `${signPrefix(value, signed)}${body}`;
}

/** `value` is a fraction (0.0123 → +1.23%). */
export function formatPercent(
  value: number,
  options: { decimals?: number; signed?: boolean } = {},
): string {
  const { decimals = 2, signed = true } = options;
  if (!Number.isFinite(value)) return "—";
  return `${signPrefix(value, signed)}${Math.abs(value * 100).toFixed(decimals)}%`;
}

export function formatCompact(value: number, locale: NumberLocale = "en-US"): string {
  if (!Number.isFinite(value)) return "—";
  const abs = Math.abs(value);
  if (locale === "en-IN") {
    if (abs >= 1e7) return `${(value / 1e7).toFixed(2)} Cr`;
    if (abs >= 1e5) return `${(value / 1e5).toFixed(2)} L`;
  }
  if (abs >= 1e9) return `${(value / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${(value / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `${(value / 1e3).toFixed(1)}K`;
  return value.toFixed(0);
}

export function formatPrice(value: number, currency: Currency, decimals = 2, locale: NumberLocale = "en-IN"): string {
  return formatMoney(value, { currency, decimals, locale: currency === "USD" ? "en-US" : locale });
}

export function formatRatio(value: number, decimals = 2): string {
  if (!Number.isFinite(value)) return "—";
  return value.toFixed(decimals);
}

/* --------------------------------- Dates ---------------------------------- */

export function formatDate(
  iso: string,
  options: { timezone?: TimezoneOption; style?: "short" | "medium" | "long" } = {},
): string {
  const { timezone = "Asia/Kolkata", style = "medium" } = options;
  const date = iso.length <= 10 ? new Date(`${iso}T00:00:00Z`) : new Date(iso);
  const opts: Intl.DateTimeFormatOptions =
    style === "short"
      ? { day: "2-digit", month: "short" }
      : style === "long"
        ? { weekday: "long", day: "numeric", month: "long", year: "numeric" }
        : { day: "2-digit", month: "short", year: "numeric" };
  return new Intl.DateTimeFormat("en-GB", {
    ...opts,
    timeZone: iso.length <= 10 ? "UTC" : timezone,
  }).format(date);
}

export function formatDateTime(iso: string, timezone: TimezoneOption = "Asia/Kolkata"): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: timezone,
  }).format(new Date(iso));
}

export function formatTime(iso: string, timezone: TimezoneOption = "Asia/Kolkata", withSeconds = false): string {
  return new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    second: withSeconds ? "2-digit" : undefined,
    hour12: false,
    timeZone: timezone,
  }).format(new Date(iso));
}

/** Relative time against the frozen demo clock (or a supplied reference). */
export function formatRelative(iso: string, reference: string): string {
  const diffMs = new Date(reference).getTime() - new Date(iso).getTime();
  const mins = Math.round(diffMs / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.round(days / 30);
  return `${months}mo ago`;
}

export function tzShortLabel(timezone: TimezoneOption): string {
  switch (timezone) {
    case "Asia/Kolkata":
      return "IST";
    case "America/New_York":
      return "ET";
    case "Europe/London":
      return "UK";
    case "Asia/Singapore":
      return "SGT";
    default:
      return "UTC";
  }
}
