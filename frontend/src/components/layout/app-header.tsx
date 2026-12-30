"use client";

import * as React from "react";
import { HelpCircle, Keyboard, Search, UserCheck, Zap } from "lucide-react";
import { toast } from "sonner";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import { Breadcrumbs } from "@/components/layout/breadcrumbs";
import { NotificationPanel } from "@/components/layout/notification-panel";
import { UserMenu } from "@/components/layout/user-menu";
import { useQuantEdge } from "@/components/providers/quantedge-store";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { DEMO_AS_OF_LABEL } from "@/constants/app";
import { DEMO_PERSONAS } from "@/constants/navigation";
import { quantEdgeApi, type BackendMarketCalendarResponse } from "@/lib/api-client";

export function AppHeader({
  onOpenQuickTrade,
  onOpenShortcuts,
}: {
  onOpenQuickTrade?: () => void;
  onOpenShortcuts?: () => void;
} = {}) {
  const {
    setSearchOpen,
    setGuideOpen,
    experienceMode,
    setExperienceMode,
    activeUserId,
    setActiveUserId,
    activeRoleId,
    authMode,
  } = useQuantEdge();

  const [session, setSession] = React.useState<BackendMarketCalendarResponse["session"] | null>(null);

  React.useEffect(() => {
    let active = true;
    quantEdgeApi
      .getMarketCalendar()
      .then((res) => {
        if (active && res?.session) setSession(res.session);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const sessionState = session?.nse_equity ?? "CLOSED";
  const isOpen = sessionState === "OPEN";
  const isTransition = sessionState === "PRE_OPEN" || sessionState === "POST_CLOSE";
  const statusLabel = isOpen
    ? "NSE Open · IST"
    : sessionState === "PRE_OPEN"
      ? "NSE Pre-Open · IST"
      : sessionState === "POST_CLOSE"
        ? "NSE Post-Close · IST"
        : session?.holiday_name
          ? "NSE Holiday · IST"
          : "NSE Closed · IST";
  const dotClass = isOpen ? "bg-positive" : isTransition ? "bg-warning" : "bg-subtle";

  return (
    <>
      <header className="sticky top-0 z-30 flex h-13 shrink-0 items-center justify-between gap-3 border-b border-border bg-sidebar/95 px-3 backdrop-blur sm:px-4">
        {/* Left: Sidebar trigger + Breadcrumbs */}
        <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
          <SidebarTrigger className="size-8 shrink-0 text-muted-foreground hover:text-foreground" />
          <Separator orientation="vertical" className="h-4 shrink-0 bg-border" />
          <div className="min-w-0 flex-1 overflow-hidden">
            <Breadcrumbs />
          </div>
        </div>

        {/* Right: Experience Mode + Demo RBAC Persona + Search + Market Status + Notifications */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <div
            className="hidden items-center rounded-md border border-border bg-surface p-0.5 2xl:inline-flex"
            title="Experience Mode (independent of RBAC authorization role)"
          >
            {(
              [
                { id: "visual", label: "Beginner" },
                { id: "hybrid", label: "Intermediate" },
                { id: "developer", label: "Advanced" },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setExperienceMode(m.id);
                  toast.info(`Switched to ${m.label} Experience`);
                }}
                className={
                  experienceMode === m.id
                    ? "rounded bg-primary px-2 py-0.5 text-[11px] font-semibold text-primary-foreground"
                    : "rounded px-2 py-0.5 text-[11px] font-medium text-muted-foreground hover:text-foreground"
                }
              >
                {m.label}
              </button>
            ))}
          </div>

          {authMode === "jwt" ? (
            <div
              className="hidden h-8 items-center gap-1.5 rounded-md border border-border bg-surface px-2.5 text-xs md:inline-flex"
              title="Authenticated Workspace Role (server-enforced RBAC)"
            >
              <UserCheck className="size-3.5 text-positive" />
              <span className="max-w-[115px] truncate font-mono text-[11px] text-foreground">
                {activeRoleId}
              </span>
            </div>
          ) : (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  className="hidden h-8 gap-1.5 border-border bg-surface px-2.5 text-xs text-muted-foreground hover:bg-surface-2 hover:text-foreground md:inline-flex"
                  title="Switch local workspace role"
                >
                  <UserCheck className="size-3.5 text-primary" />
                  <span className="max-w-[115px] truncate font-mono text-[11px] text-foreground">
                    {activeRoleId}
                  </span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64 border-border bg-popover">
                <DropdownMenuLabel className="text-[10px] font-semibold tracking-wider text-subtle uppercase">
                  Workspace Role Switcher (Local)
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {DEMO_PERSONAS.map((p) => (
                  <DropdownMenuItem
                    key={p.id}
                    onClick={() => {
                      setActiveUserId(p.id);
                      setExperienceMode(p.mode);
                      toast.info(`Switched role to ${p.label} (server-enforced RBAC)`);
                    }}
                    className={
                      activeUserId === p.id
                        ? "bg-surface-2 text-xs font-semibold text-primary"
                        : "text-xs"
                    }
                  >
                    {p.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => setSearchOpen(true)}
            className="h-8 gap-2 border-border bg-surface px-2.5 text-xs text-muted-foreground hover:bg-surface-2 hover:text-foreground"
          >
            <Search className="size-3.5" />
            <span className="hidden lg:inline">Search...</span>
            <kbd className="hidden rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px] text-subtle sm:inline">
              ⌘K
            </kbd>
          </Button>

          {/* Live IST Exchange Session Status */}
          <Popover>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="hidden h-8 gap-2 border-border bg-surface px-2.5 text-xs text-muted-foreground hover:bg-surface-2 hover:text-foreground sm:inline-flex"
              >
                <span className={`size-2 rounded-full ${dotClass}`} />
                <span>{statusLabel}</span>
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-76 border-border bg-popover p-3">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-foreground">NSE / BSE Session</span>
                  <span
                    className={
                      isOpen
                        ? "rounded bg-positive/15 px-1.5 py-0.5 text-[10px] font-semibold text-positive"
                        : isTransition
                          ? "rounded bg-warning/15 px-1.5 py-0.5 text-[10px] font-semibold text-warning"
                          : "rounded bg-surface-2 px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground"
                    }
                  >
                    {sessionState}
                  </span>
                </div>
                <div className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between rounded-md border border-border/60 bg-surface px-2.5 py-1.5">
                    <span className="text-subtle">IST Clock</span>
                    <span className="font-mono text-[11px] text-foreground tabular-nums">
                      {session ? `${session.timestamp_ist.replace("T", " ").slice(0, 19)} IST` : "Asia/Kolkata"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-md border border-border/60 bg-surface px-2.5 py-1.5">
                    <span className="text-subtle">Session Hours</span>
                    <span className="text-[11px] text-foreground">
                      {session?.session_hours ?? "09:15–15:30 IST"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-md border border-border/60 bg-surface px-2.5 py-1.5">
                    <span className="text-subtle">Next Trading Day</span>
                    <span className="font-mono text-[11px] text-foreground tabular-nums">
                      {session?.next_trading_day ?? "—"}
                    </span>
                  </div>
                </div>
                <p className="text-[11px] leading-relaxed text-subtle">
                  Paper trading engine active with NSE/BSE <code>CSV_IMPORTED</code> snapshots (
                  {DEMO_AS_OF_LABEL}) and labelled sample fallback series. Add licensed vendor keys
                  in <code>backend/.env</code> for live feeds.
                </p>
              </div>
            </PopoverContent>
          </Popover>

          <NotificationPanel />

          {onOpenQuickTrade && (
            <Button
              variant="outline"
              size="sm"
              onClick={onOpenQuickTrade}
              className="hidden h-8 gap-1.5 border-primary/40 bg-primary/10 px-2.5 text-xs font-semibold text-primary hover:bg-primary/20 sm:inline-flex"
              title="Quick Paper Trade (Shift+T)"
            >
              <Zap className="size-3.5" />
              <span className="hidden lg:inline">Quick Trade</span>
            </Button>
          )}

          {onOpenShortcuts && (
            <Button
              variant="ghost"
              size="icon"
              onClick={onOpenShortcuts}
              className="hidden size-8 text-muted-foreground hover:text-foreground sm:inline-flex"
              aria-label="Keyboard shortcuts"
              title="Keyboard shortcuts (?)"
            >
              <Keyboard className="size-4" />
            </Button>
          )}

          <Button
            variant="ghost"
            size="icon"
            onClick={() => setGuideOpen(true)}
            className="size-8 text-muted-foreground hover:text-foreground"
            aria-label="How to use this page"
            title="How to use this page"
          >
            <HelpCircle className="size-4" />
          </Button>

          <UserMenu />
        </div>
      </header>
    </>
  );
}
