import type { LucideIcon } from "lucide-react";
import {
  Activity,
  Bell,
  BookOpen,
  Blocks,
  Briefcase,
  CandlestickChart,
  Code2,
  Compass,
  Cpu,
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
  ShieldCheck,
  Sliders,
  Sparkles,
  Star,
  Store,
  Terminal,
} from "lucide-react";

export interface NavItem {
  title: string;
  href: string;
  icon: LucideIcon;
  badge?: string;
  description: string;
  requiredPermission?: string;
  modes?: ("visual" | "hybrid" | "developer")[];
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: "WORKSPACE",
    items: [
      { title: "Command Center", href: "/command-center", icon: LayoutDashboard, description: "Unified ₹10L paper account & 6M portfolio simulator", requiredPermission: "dashboard:read" },
      { title: "Markets", href: "/markets", icon: CandlestickChart, description: "NSE & BSE multi-asset market monitor", requiredPermission: "market_data:read" },
      { title: "Quant Intelligence", href: "/intelligence", icon: Sparkles, description: "Market regime, strategy health, NIFTY 50 screener & data-grounded Q&A", requiredPermission: "dashboard:read" },
      { title: "Watchlists", href: "/watchlists", icon: Star, description: "Custom symbol watchlists", requiredPermission: "market_data:read", modes: ["hybrid", "developer"] },
    ],
  },
  {
    label: "STRATEGIES",
    items: [
      { title: "Marketplace", href: "/marketplace", icon: Store, description: "Curated strategy templates with 1-click clone", requiredPermission: "dashboard:read" },
      { title: "Strategy Builder", href: "/strategy-lab", icon: FlaskConical, description: "No-code visual & hybrid rule builder", requiredPermission: "strategy:create" },
      { title: "Backtesting Studio", href: "/backtesting", icon: Gauge, description: "Event-driven chronological backtester & Monte Carlo", requiredPermission: "backtest:run" },
      { title: "Strategy Library", href: "/strategies", icon: Library, description: "Workspace strategies & lifecycle management", requiredPermission: "dashboard:read", modes: ["hybrid", "developer"] },
      { title: "Parameter Optimizer", href: "/optimizer", icon: Sliders, description: "Walk-forward IS/OOS anti-overfitting optimizer", requiredPermission: "backtest:run", modes: ["hybrid", "developer"] },
      { title: "Algorithm Library", href: "/algorithms", icon: Cpu, description: "25+ operational trend, momentum, volatility & statistical algorithms", requiredPermission: "market_data:read", modes: ["hybrid", "developer"] },
      { title: "Options Terminal", href: "/options", icon: Layers, description: "Strike-wise option chain, Black-Scholes Greeks, IV solver & payoff lab", requiredPermission: "market_data:read", modes: ["hybrid", "developer"] },
    ],
  },
  {
    label: "PORTFOLIO",
    items: [
      { title: "Paper Account (₹10L)", href: "/execution", icon: Terminal, description: "₹10L paper order ticket, ledger & kill switch", requiredPermission: "paper:order" },
      { title: "Portfolio Overview", href: "/portfolio", icon: Briefcase, description: "Capital allocation, holdings & exposure", requiredPermission: "portfolio:read", modes: ["hybrid", "developer"] },
      { title: "Positions", href: "/positions", icon: Layers, description: "Open simulated holdings & strategy attribution", requiredPermission: "portfolio:read", modes: ["hybrid", "developer"] },
      { title: "Orders", href: "/orders", icon: FileSpreadsheet, description: "Simulated order blotter", requiredPermission: "portfolio:read", modes: ["hybrid", "developer"] },
      { title: "Risk & Performance", href: "/risk", icon: ShieldAlert, description: "VaR, CVaR, drawdown, correlation & guardrails", requiredPermission: "portfolio:read", modes: ["hybrid", "developer"] },
      { title: "Performance Analytics", href: "/performance", icon: LineChart, description: "Cumulative, monthly & strategy attribution", requiredPermission: "portfolio:read", modes: ["developer"] },
      { title: "Trading Journal", href: "/journal", icon: BookOpen, description: "Trade post-mortems & lessons learned", requiredPermission: "dashboard:read", modes: ["hybrid", "developer"] },
    ],
  },
  {
    label: "RESEARCH & QUANT",
    items: [
      { title: "Datasets & CSV Import", href: "/data-sources", icon: Database, description: "Licensed NSE/BSE/TrueData adapters & CSV importer", requiredPermission: "market_data:read", modes: ["hybrid", "developer"] },
      { title: "Experiments", href: "/experiments", icon: GitCompareArrows, description: "Persisted backtest runs & overfitting warnings", requiredPermission: "backtest:run", modes: ["hybrid", "developer"] },
      { title: "Research Workspace", href: "/research", icon: NotebookPen, description: "Factor studies & pairs statistical analysis", requiredPermission: "experiment:manage", modes: ["developer"] },
      { title: "Python Workspace", href: "/python-workspace", icon: Code2, description: "Python strategy editor, AST security validator & versioning", requiredPermission: "python:execute", modes: ["developer"] },
      { title: "API Explorer", href: "/developer-api", icon: Terminal, description: "REST API reference, OpenAPI docs & health check", requiredPermission: "api:access", modes: ["developer"] },
    ],
  },
  {
    label: "SYSTEM",
    items: [
      { title: "Users, Roles & Audit", href: "/admin/roles", icon: ShieldCheck, description: "Multi-workspace RBAC, invitations & audit logs", requiredPermission: "audit:read", modes: ["hybrid", "developer"] },
      { title: "Integrations", href: "/integrations", icon: Blocks, description: "Brokerage, data & analytics marketplace", requiredPermission: "dashboard:read", modes: ["developer"] },
      { title: "Notifications", href: "/notifications", icon: Bell, description: "Strategy, market & risk alerts", requiredPermission: "dashboard:read", modes: ["hybrid", "developer"] },
      { title: "Settings", href: "/settings", icon: Settings, description: "Appearance, dashboard & regional preferences", requiredPermission: "dashboard:read" },
      { title: "How to Use Guide", href: "/guide", icon: Compass, description: "Step-by-step guides & playbooks for every screen", requiredPermission: "dashboard:read" },
    ],
  },
];

export const ALL_NAV_ITEMS: (NavItem & { group: string })[] = NAV_GROUPS.flatMap((g) =>
  g.items.map((item) => ({ ...item, group: g.label })),
);

export function findNavItem(pathname: string): (NavItem & { group: string }) | undefined {
  return ALL_NAV_ITEMS.find((item) => pathname === item.href || pathname.startsWith(`${item.href}/`));
}

export const MARKET_SESSIONS: {
  venue: string;
  label: string;
  status: "open" | "closed";
  hours: string;
}[] = [
  { venue: "NSE", label: "NSE", status: "closed", hours: "09:15–15:30 IST" },
  { venue: "BSE", label: "BSE", status: "closed", hours: "09:15–15:30 IST" },
];

export const DEMO_PERSONAS = [
  { id: "usr-admin", label: "Vishnu J. (Super Admin / PM)", mode: "hybrid" as const },
  { id: "usr-beginner", label: "Aarav Mehta (Beginner Trader)", mode: "visual" as const },
  { id: "usr-trader", label: "Priya Nair (Advanced Trader)", mode: "hybrid" as const },
  { id: "usr-developer", label: "Rohan Kulkarni (Developer)", mode: "developer" as const },
  { id: "usr-quant", label: "Ananya Rao (Quant Researcher)", mode: "developer" as const },
  { id: "usr-viewer", label: "Kiran Sharma (Read-only Viewer)", mode: "visual" as const },
];

export { Activity };
