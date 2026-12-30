"use client";

import * as React from "react";
import { INITIAL_JOURNAL_ENTRIES } from "@/data/mock/journal";
import {
  DEFAULT_SETTINGS,
  INITIAL_DATA_PROVIDERS,
  INITIAL_INTEGRATIONS,
  INITIAL_NOTIFICATIONS,
  INITIAL_WATCHLISTS,
  RESEARCH_NOTEBOOKS,
  WORKSPACES,
} from "@/data/mock/platform";
import { STRATEGIES } from "@/data/mock/strategies";
import {
  API_BASE_URL,
  getApiAccessToken,
  quantEdgeApi,
  setApiAccessToken,
  setApiAuthContext,
  type AuthSessionPayload,
} from "@/lib/api-client";
import type {
  AppNotification,
  AppSettings,
  DataProvider,
  Integration,
  JournalEntry,
  ResearchNotebook,
  Strategy,
  StrategyStatus,
  Watchlist,
  Workspace,
} from "@/types";

interface QuantEdgeContextValue {
  /* Workspace & QuantEdge 2.0 Experience Mode + RBAC Persona */
  workspaces: Workspace[];
  activeWorkspace: Workspace;
  setActiveWorkspaceId: (id: string) => void;
  experienceMode: "visual" | "hybrid" | "developer";
  setExperienceMode: (mode: "visual" | "hybrid" | "developer") => void;
  activeUserId: string;
  setActiveUserId: (id: string) => void;
  activeRoleId: string;
  permissions: string[];
  hasPermission: (perm?: string) => boolean;
  authMode: "jwt" | "demo_header";
  isAuthenticated: boolean;
  loginWithSession: (payload: AuthSessionPayload) => void;
  logoutSession: () => Promise<void>;

  /* Global search */
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;

  /* Context-aware How to Use Guide Drawer */
  guideOpen: boolean;
  setGuideOpen: (open: boolean) => void;

  /* Watchlists */
  watchlists: Watchlist[];
  createWatchlist: (name: string, description?: string) => string;
  deleteWatchlist: (id: string) => void;
  addSymbolToWatchlist: (watchlistId: string, symbol: string) => void;
  removeSymbolFromWatchlist: (watchlistId: string, symbol: string) => void;

  /* Strategies */
  strategies: Strategy[];
  addStrategy: (strategy: Omit<Strategy, "id" | "lastModified" | "isUserCreated">) => Strategy;
  updateStrategyStatus: (id: string, status: StrategyStatus) => void;
  deleteStrategy: (id: string) => void;

  /* Journal */
  journalEntries: JournalEntry[];
  addJournalEntry: (entry: Omit<JournalEntry, "id" | "createdAt">) => JournalEntry;
  deleteJournalEntry: (id: string) => void;

  /* Notifications */
  notifications: AppNotification[];
  unreadCount: number;
  markNotificationRead: (id: string, read?: boolean) => void;
  markAllNotificationsRead: () => void;
  dismissNotification: (id: string) => void;

  /* Data providers & integrations */
  dataProviders: DataProvider[];
  toggleDataProvider: (id: string) => void;
  syncDataProvider: (id: string) => void;
  integrations: Integration[];
  toggleIntegration: (id: string) => void;

  /* Research notebooks */
  notebooks: ResearchNotebook[];
  addNotebook: (nb: Omit<ResearchNotebook, "id" | "updatedAt">) => void;

  /* Settings */
  settings: AppSettings;
  updateSettings: (patch: Partial<AppSettings>) => void;
  updateDashboardSettings: (patch: Partial<AppSettings["dashboard"]>) => void;
  updateNotificationSettings: (patch: Partial<AppSettings["notifications"]>) => void;
  resetSettings: () => void;
}

const QuantEdgeContext = React.createContext<QuantEdgeContextValue | null>(null);

// Deduplicate React 19 StrictMode double-mount refresh calls so single-use
// rotating HttpOnly refresh cookies are never consumed & revoked by a duplicate request.
let inflightRefresh: Promise<AuthSessionPayload | null> | null = null;
function fetchRefreshOnce(): Promise<AuthSessionPayload | null> {
  if (!inflightRefresh) {
    inflightRefresh = quantEdgeApi
      .authRefresh()
      .catch(() => null)
      .finally(() => {
        setTimeout(() => {
          inflightRefresh = null;
        }, 1000);
      });
  }
  return inflightRefresh;
}

export function QuantEdgeProvider({ children }: { children: React.ReactNode }) {
  const [activeWorkspaceId, _setActiveWorkspaceId] = React.useState<string>("ws-personal");
  const [experienceMode, setExperienceMode] = React.useState<"visual" | "hybrid" | "developer">("hybrid");
  const [activeUserId, _setActiveUserId] = React.useState<string>("usr-admin");
  const [authMode, setAuthMode] = React.useState<"jwt" | "demo_header">("demo_header");
  const [authBootstrapped, setAuthBootstrapped] = React.useState(false);

  // Keep module-level API auth headers synchronously aligned with current React state
  setApiAuthContext(activeUserId, activeWorkspaceId);

  const setActiveWorkspaceId = React.useCallback(
    (id: string) => {
      setApiAuthContext(activeUserId, id);
      _setActiveWorkspaceId(id);
    },
    [activeUserId],
  );

  const setActiveUserId = React.useCallback(
    (id: string) => {
      // Switching demo persona drops back to demo_header mode explicitly
      setApiAccessToken(null);
      setAuthMode("demo_header");
      setApiAuthContext(id, activeWorkspaceId);
      _setActiveUserId(id);
    },
    [activeWorkspaceId],
  );
  const [activeRoleId, setActiveRoleId] = React.useState<string>("super_admin");
  const [permissions, setPermissions] = React.useState<string[]>([
    "dashboard:read", "market_data:read", "strategy:create", "strategy:edit",
    "strategy:approve", "python:execute", "backtest:run", "experiment:manage",
    "paper:deploy", "paper:order", "portfolio:read", "risk:config",
    "account:admin", "user:manage", "workspace:manage", "api:access", "audit:read",
  ]);
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [guideOpen, setGuideOpen] = React.useState(false);
  const [watchlists, setWatchlists] = React.useState<Watchlist[]>(INITIAL_WATCHLISTS);
  const [strategies, setStrategies] = React.useState<Strategy[]>(STRATEGIES);
  const [journalEntries, setJournalEntries] = React.useState<JournalEntry[]>(INITIAL_JOURNAL_ENTRIES);
  const [notifications, setNotifications] = React.useState<AppNotification[]>(INITIAL_NOTIFICATIONS);
  const [dataProviders, setDataProviders] = React.useState<DataProvider[]>(INITIAL_DATA_PROVIDERS);
  const [integrations, setIntegrations] = React.useState<Integration[]>(INITIAL_INTEGRATIONS);
  const [notebooks, setNotebooks] = React.useState<ResearchNotebook[]>(RESEARCH_NOTEBOOKS);
  const [settings, setSettings] = React.useState<AppSettings>(DEFAULT_SETTINGS);

  // Sync visual preferences to <html> attributes
  React.useEffect(() => {
    const root = document.documentElement;
    root.dataset.accent = settings.accent;
    root.dataset.density = settings.density;
    root.classList.toggle("reduce-motion", settings.reduceMotion);
  }, [settings.accent, settings.density, settings.reduceMotion]);

  // Global Cmd/Ctrl+K shortcut for search dialog
  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Sync RBAC permissions from backend when active demo user or workspace changes
  React.useEffect(() => {
    if (!authBootstrapped) return;
    let active = true;
    const token = getApiAccessToken();
    const headers: Record<string, string> = token
      ? { Authorization: `Bearer ${token}`, "X-Workspace-Id": activeWorkspaceId }
      : { "X-User-Id": activeUserId, "X-Workspace-Id": activeWorkspaceId };
    fetch(`${API_BASE_URL}/iam/me`, {
      headers,
      credentials: "include",
      cache: "no-store",
    })
      .then((r) => {
        if (r.status === 401) {
          if (
            active &&
            !getApiAccessToken() &&
            typeof window !== "undefined" &&
            window.location.pathname !== "/login"
          ) {
            window.location.replace("/login");
          }
          return null;
        }
        return r.ok ? r.json() : null;
      })
      .then((data) => {
        if (!active || !data) return;
        // Prevent a stale unauthenticated response from clobbering an active JWT session
        if (!token && getApiAccessToken()) return;
        setAuthMode(data.auth_mode === "jwt" ? "jwt" : "demo_header");
        setActiveRoleId(data.role_id ?? "viewer");
        setPermissions(Array.isArray(data.permissions) ? data.permissions : []);
        if (data.user?.display_name) {
          setSettings((prev) => ({
            ...prev,
            displayName: data.user.display_name,
            email: data.user.email ?? prev.email,
            role: data.user.persona ?? prev.role,
          }));
        }
      })
      .catch(() => {
        // Offline fallback keeps current permissions
      });
    return () => {
      active = false;
    };
  }, [activeUserId, activeWorkspaceId, authBootstrapped]);

  const loginWithSession = React.useCallback((payload: AuthSessionPayload) => {
    setApiAccessToken(payload.access_token);
    setApiAuthContext(payload.user.id, payload.workspace_id);
    setAuthMode("jwt");
    _setActiveUserId(payload.user.id);
    _setActiveWorkspaceId(payload.workspace_id);
    setActiveRoleId(payload.role_id);
    setPermissions(payload.permissions);
    setExperienceMode(payload.user.default_mode ?? "visual");
    setSettings((prev) => ({
      ...prev,
      displayName: payload.user.display_name,
      email: payload.user.email,
      role: payload.user.persona,
    }));
  }, []);

  const logoutSession = React.useCallback(async () => {
    await quantEdgeApi.authLogout().catch(() => null);
    setApiAccessToken(null);
    setAuthMode("demo_header");
    setApiAuthContext("usr-admin", "ws-personal");
    _setActiveUserId("usr-admin");
    _setActiveWorkspaceId("ws-personal");
  }, []);

  // On initial mount, silently restore an existing HttpOnly refresh session if present
  React.useEffect(() => {
    let active = true;
    fetchRefreshOnce()
      .then((payload) => {
        if (!active || !payload?.access_token) return;
        loginWithSession(payload);
      })
      .finally(() => {
        if (active) setAuthBootstrapped(true);
      });
    return () => {
      active = false;
    };
  }, [loginWithSession]);

  const hasPermission = React.useCallback(
    (perm?: string) => (!perm ? true : permissions.includes(perm)),
    [permissions],
  );

  const activeWorkspace = React.useMemo(
    () => WORKSPACES.find((w) => w.id === activeWorkspaceId) ?? WORKSPACES[0],
    [activeWorkspaceId],
  );

  const createWatchlist = React.useCallback((name: string, description?: string) => {
    const id = `wl-${Date.now()}`;
    setWatchlists((prev) => [...prev, { id, name: name.trim(), description: description?.trim(), symbols: [] }]);
    return id;
  }, []);

  const deleteWatchlist = React.useCallback((id: string) => {
    setWatchlists((prev) => (prev.length > 1 ? prev.filter((w) => w.id !== id) : prev));
  }, []);

  const addSymbolToWatchlist = React.useCallback((watchlistId: string, symbol: string) => {
    setWatchlists((prev) =>
      prev.map((w) =>
        w.id === watchlistId && !w.symbols.includes(symbol)
          ? { ...w, symbols: [...w.symbols, symbol] }
          : w,
      ),
    );
  }, []);

  const removeSymbolFromWatchlist = React.useCallback((watchlistId: string, symbol: string) => {
    setWatchlists((prev) =>
      prev.map((w) =>
        w.id === watchlistId ? { ...w, symbols: w.symbols.filter((s) => s !== symbol) } : w,
      ),
    );
  }, []);

  const addStrategy = React.useCallback(
    (input: Omit<Strategy, "id" | "lastModified" | "isUserCreated">) => {
      const created: Strategy = {
        ...input,
        id: `stg-user-${Date.now()}`,
        lastModified: new Date().toISOString(),
        isUserCreated: true,
      };
      setStrategies((prev) => [created, ...prev]);
      return created;
    },
    [],
  );

  const updateStrategyStatus = React.useCallback((id: string, status: StrategyStatus) => {
    setStrategies((prev) =>
      prev.map((s) =>
        s.id === id
          ? {
              ...s,
              status,
              health: status === "active" ? "healthy" : status === "paused" ? "idle" : s.health,
              lastModified: new Date().toISOString(),
            }
          : s,
      ),
    );
  }, []);

  const deleteStrategy = React.useCallback((id: string) => {
    setStrategies((prev) => prev.filter((s) => s.id !== id));
  }, []);

  const addJournalEntry = React.useCallback(
    (entry: Omit<JournalEntry, "id" | "createdAt">) => {
      const created: JournalEntry = {
        ...entry,
        id: `jrn-${Date.now()}`,
        createdAt: new Date().toISOString(),
      };
      setJournalEntries((prev) => [created, ...prev]);
      return created;
    },
    [],
  );

  const deleteJournalEntry = React.useCallback((id: string) => {
    setJournalEntries((prev) => prev.filter((e) => e.id !== id));
  }, []);

  const unreadCount = React.useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications],
  );

  const markNotificationRead = React.useCallback((id: string, read = true) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read } : n)));
  }, []);

  const markAllNotificationsRead = React.useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  const dismissNotification = React.useCallback((id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const toggleDataProvider = React.useCallback((id: string) => {
    setDataProviders((prev) =>
      prev.map((p) => {
        if (p.id !== id) return p;
        const connected = p.status === "connected" || p.status === "degraded";
        return connected
          ? { ...p, status: "disconnected", latencyMs: null }
          : { ...p, status: "connected", latencyMs: 158, lastSync: new Date().toISOString() };
      }),
    );
  }, []);

  const syncDataProvider = React.useCallback((id: string) => {
    setDataProviders((prev) =>
      prev.map((p) =>
        p.id === id
          ? {
              ...p,
              status: "connected",
              lastSync: new Date().toISOString(),
              latencyMs: p.latencyMs ?? 164,
              requestsToday: Math.min(p.requestLimit, p.requestsToday + 12),
            }
          : p,
      ),
    );
  }, []);

  const toggleIntegration = React.useCallback((id: string) => {
    setIntegrations((prev) =>
      prev.map((intg) =>
        intg.id === id
          ? { ...intg, status: intg.status === "connected" ? "available" : "connected" }
          : intg,
      ),
    );
  }, []);

  const addNotebook = React.useCallback((nb: Omit<ResearchNotebook, "id" | "updatedAt">) => {
    setNotebooks((prev) => [
      { ...nb, id: `nb-${Date.now()}`, updatedAt: new Date().toISOString() },
      ...prev,
    ]);
  }, []);

  const updateSettings = React.useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch, baseCurrency: "INR" }));
  }, []);

  const updateDashboardSettings = React.useCallback(
    (patch: Partial<AppSettings["dashboard"]>) => {
      setSettings((prev) => ({
        ...prev,
        dashboard: {
          ...prev.dashboard,
          ...patch,
          sections: patch.sections
            ? { ...prev.dashboard.sections, ...patch.sections }
            : prev.dashboard.sections,
        },
      }));
    },
    [],
  );

  const updateNotificationSettings = React.useCallback(
    (patch: Partial<AppSettings["notifications"]>) => {
      setSettings((prev) => ({
        ...prev,
        notifications: { ...prev.notifications, ...patch },
      }));
    },
    [],
  );

  const resetSettings = React.useCallback(() => {
    setSettings(DEFAULT_SETTINGS);
  }, []);

  const value: QuantEdgeContextValue = {
    workspaces: WORKSPACES,
    activeWorkspace,
    setActiveWorkspaceId,
    experienceMode,
    setExperienceMode,
    activeUserId,
    setActiveUserId,
    activeRoleId,
    permissions,
    hasPermission,
    authMode,
    isAuthenticated: authMode === "jwt",
    loginWithSession,
    logoutSession,
    searchOpen,
    setSearchOpen,
    guideOpen,
    setGuideOpen,
    watchlists,
    createWatchlist,
    deleteWatchlist,
    addSymbolToWatchlist,
    removeSymbolFromWatchlist,
    strategies,
    addStrategy,
    updateStrategyStatus,
    deleteStrategy,
    journalEntries,
    addJournalEntry,
    deleteJournalEntry,
    notifications,
    unreadCount,
    markNotificationRead,
    markAllNotificationsRead,
    dismissNotification,
    dataProviders,
    toggleDataProvider,
    syncDataProvider,
    integrations,
    toggleIntegration,
    notebooks,
    addNotebook,
    settings,
    updateSettings,
    updateDashboardSettings,
    updateNotificationSettings,
    resetSettings,
  };

  return <QuantEdgeContext.Provider value={value}>{children}</QuantEdgeContext.Provider>;
}

export function useQuantEdge(): QuantEdgeContextValue {
  const ctx = React.useContext(QuantEdgeContext);
  if (!ctx) throw new Error("useQuantEdge must be used inside QuantEdgeProvider");
  return ctx;
}
