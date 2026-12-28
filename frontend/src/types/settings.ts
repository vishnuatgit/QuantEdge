import type { Currency } from "./market";
import type { ChartPeriod } from "./portfolio";

export type DashboardSection =
  | "allocation"
  | "strategyPerformance"
  | "marketOverview"
  | "watchlist"
  | "recentActivity"
  | "riskOverview"
  | "strategyHealth";

export type TimezoneOption =
  | "Asia/Kolkata"
  | "America/New_York"
  | "Europe/London"
  | "Asia/Singapore"
  | "UTC";

export type NumberLocale = "en-IN" | "en-US";

export interface AppSettings {
  displayName: string;
  email: string;
  organization: string;
  role: string;
  baseCurrency: Currency;
  timezone: TimezoneOption;
  numberLocale: NumberLocale;
  dateFormat: "DD MMM YYYY" | "YYYY-MM-DD" | "MM/DD/YYYY";
  weekStartsOn: "monday" | "sunday";
  accent: "teal" | "blue";
  density: "comfortable" | "compact";
  reduceMotion: boolean;
  showDemoBanner: boolean;
  dashboard: {
    defaultPeriod: ChartPeriod;
    showBenchmark: boolean;
    sections: Record<DashboardSection, boolean>;
  };
  notifications: {
    strategy: boolean;
    market: boolean;
    risk: boolean;
    system: boolean;
    email: boolean;
    desktop: boolean;
    digest: "realtime" | "hourly" | "daily";
  };
}
