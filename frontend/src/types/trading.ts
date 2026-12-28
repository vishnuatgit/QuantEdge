/* -------------------------------------------------------------------------- */
/*  Orders, executions, journal, notifications & platform types               */
/* -------------------------------------------------------------------------- */

export type OrderSide = "BUY" | "SELL";
export type OrderType = "MARKET" | "LIMIT" | "STOP" | "STOP_LIMIT";
export type OrderStatus = "open" | "partially_filled" | "filled" | "cancelled" | "rejected";
export type TimeInForce = "DAY" | "GTC" | "IOC";

export interface Order {
  id: string;
  symbol: string;
  side: OrderSide;
  type: OrderType;
  quantity: number;
  filledQuantity: number;
  /** Limit / stop price, or average fill price for market orders. */
  price: number;
  avgFillPrice?: number;
  status: OrderStatus;
  timeInForce: TimeInForce;
  strategyId: string;
  timestamp: string;
  venue: string;
  note?: string;
}

export interface Execution {
  id: string;
  orderId: string;
  symbol: string;
  side: OrderSide;
  quantity: number;
  price: number;
  slippageBps: number;
  latencyMs: number;
  strategyId: string;
  timestamp: string;
  venue: string;
}

export type ActivityKind = "signal" | "order" | "fill" | "backtest" | "risk" | "system";

export interface ActivityItem {
  id: string;
  kind: ActivityKind;
  title: string;
  detail: string;
  timestamp: string;
  href?: string;
}

/* -------------------------------- Journal --------------------------------- */

export type TradeOutcome = "win" | "loss" | "breakeven" | "open";

export interface JournalEntry {
  id: string;
  title: string;
  symbol: string;
  strategyId: string;
  side: OrderSide;
  entryDate: string;
  exitDate?: string;
  entryPrice: number;
  exitPrice?: number;
  quantity: number;
  outcome: TradeOutcome;
  pnl?: number;
  tags: string[];
  notes: string;
  lessons: string;
  rating: 1 | 2 | 3 | 4 | 5;
  createdAt: string;
}

/* ----------------------------- Notifications ------------------------------ */

export type NotificationCategory = "strategy" | "market" | "risk" | "system";
export type NotificationSeverity = "info" | "success" | "warning" | "critical";

export interface AppNotification {
  id: string;
  category: NotificationCategory;
  severity: NotificationSeverity;
  title: string;
  message: string;
  timestamp: string;
  read: boolean;
  href?: string;
}

/* ------------------------------ Data sources ------------------------------ */

export type ConnectionStatus = "connected" | "degraded" | "disconnected" | "syncing";

export interface DataProvider {
  id: string;
  name: string;
  description: string;
  categories: string[];
  coverage: string[];
  status: ConnectionStatus;
  lastSync: string | null;
  latencyMs: number | null;
  requestsToday: number;
  requestLimit: number;
  plan: string;
}

/* ------------------------------ Integrations ------------------------------ */

export type IntegrationCategory = "Market Data" | "Brokerages" | "Analytics" | "Developer Tools";

export interface Integration {
  id: string;
  name: string;
  category: IntegrationCategory;
  description: string;
  status: "connected" | "available" | "beta";
  region: string;
  capabilities: string[];
  initials: string;
  color: string;
}

/* -------------------------------- Research -------------------------------- */

export interface ResearchNotebook {
  id: string;
  title: string;
  summary: string;
  author: string;
  updatedAt: string;
  tags: string[];
  status: "in-progress" | "review" | "published";
  findings: string[];
  cells: number;
}

/* -------------------------------- Watchlists ------------------------------ */

export interface Watchlist {
  id: string;
  name: string;
  description?: string;
  symbols: string[];
}

/* -------------------------------- Workspace ------------------------------- */

export interface Workspace {
  id: string;
  name: string;
  kind: "Personal" | "Team" | "Sandbox";
  members: number;
}
