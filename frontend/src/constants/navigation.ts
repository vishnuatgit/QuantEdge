import type { LucideIcon } from "lucide-react";
import {
  Activity,
  Bell,
  BookOpen,
  Blocks,
  Briefcase,
  CandlestickChart,
  Code2,
  Database,
  FileSpreadsheet,
  FlaskConical,
  Gauge,
  GitCompareArrows,
  LayoutDashboard,
  Layers,
  Library,
  LineChart,
  NotebookPen,
  Settings,
  ShieldAlert,
  Star,
  Terminal,
} from "lucide-react";

export interface NavItem {
  title: string;
  href: string;
  icon: LucideIcon;
  badge?: string;
  description: string;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: "OVERVIEW",
    items: [
      { title: "Command Center", href: "/command-center", icon: LayoutDashboard, description: "Unified portfolio, strategy and market intelligence" },
      { title: "Markets", href: "/markets", icon: CandlestickChart, description: "Multi-asset market monitor across 8 asset classes" },
      { title: "Watchlists", href: "/watchlists", icon: Star, description: "Custom symbol watchlists with local state" },
    ],
  },
  {
    label: "QUANT RESEARCH",
    items: [
      { title: "Strategy Lab", href: "/strategy-lab", icon: FlaskConical, description: "Visual condition builder and risk configurator" },
      { title: "Strategy Library", href: "/strategies", icon: Library, description: "Systematic strategy catalogue and performance" },
      { title: "Backtesting Studio", href: "/backtesting", icon: Gauge, description: "Event-driven historical evaluation and tearsheets" },
      { title: "Experiment Tracking", href: "/experiments", icon: GitCompareArrows, description: "Persisted backtest runs, metrics and overfitting checks" },
      { title: "Research Workspace", href: "/research", icon: NotebookPen, description: "Factor research notes and hypothesis tracker" },
    ],
  },
  {
    label: "PORTFOLIO",
    items: [
      { title: "Portfolio Overview", href: "/portfolio", icon: Briefcase, description: "Capital allocation, holdings and sector exposure" },
      { title: "Positions", href: "/positions", icon: Layers, description: "Open simulated holdings and strategy attribution" },
      { title: "Orders", href: "/orders", icon: FileSpreadsheet, description: "Read-only simulated order blotter" },
      { title: "Execution Center", href: "/execution", icon: Terminal, description: "Paper trading monitor and execution health" },
    ],
  },
  {
    label: "ANALYTICS",
    items: [
      { title: "Risk Analytics", href: "/risk", icon: ShieldAlert, description: "VaR, CVaR, drawdown, beta and correlations" },
      { title: "Performance", href: "/performance", icon: LineChart, description: "Cumulative, monthly, annual and strategy attribution" },
      { title: "Trading Journal", href: "/journal", icon: BookOpen, description: "Trade post-mortems, tags and lessons learned" },
    ],
  },
  {
    label: "PLATFORM",
    items: [
      { title: "Data Sources", href: "/data-sources", icon: Database, description: "Hypothetical market data provider adapters" },
      { title: "Integrations", href: "/integrations", icon: Blocks, description: "Brokerage, analytics and developer marketplace" },
      { title: "Notifications", href: "/notifications", icon: Bell, description: "Strategy, market, risk and system alerts" },
      { title: "Settings", href: "/settings", icon: Settings, description: "Appearance, dashboard, regional and app info" },
      { title: "Developer API", href: "/developer-api", icon: Code2, description: "REST API reference, OpenAPI docs and health check" },
    ],
  },
];

export const ALL_NAV_ITEMS: (NavItem & { group: string })[] = NAV_GROUPS.flatMap((g) =>
  g.items.map((item) => ({ ...item, group: g.label })),
);

export function findNavItem(pathname: string): (NavItem & { group: string }) | undefined {
  return ALL_NAV_ITEMS.find((item) => pathname === item.href || pathname.startsWith(`${item.href}/`));
}

export const MARKET_SESSIONS = [
  { venue: "NSE", label: "NSE", status: "closed" as const, hours: "09:15–15:30 IST" },
  { venue: "US", label: "US Equities", status: "open" as const, hours: "09:30–16:00 ET" },
  { venue: "CRYPTO", label: "Crypto", status: "open" as const, hours: "24/7" },
];

export { Activity };
