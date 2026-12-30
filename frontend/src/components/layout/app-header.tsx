"use client";

import * as React from "react";
import { Clock, HelpCircle, Keyboard, Search, UserCheck, Zap } from "lucide-react";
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
  const [nowMs, setNowMs] = React.useState<number | null>(null);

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

  React.useEffect(() => {
    const tick = () => setNowMs(Date.now());
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);

  const istLive = React.useMemo(() => {
    if (nowMs === null) return null;
    const nowDate = new Date(nowMs);
    const timeStr = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).format(nowDate);
    const dateStr = new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      weekday: "short",
      day: "2-digit",
      month: "short",
      year: "numeric",
    }).format(nowDate);

    // IST is fixed UTC+05:30 (no DST)
    const istOffsetMs = 330 * 60 * 1000;
    const istNow = new Date(nowMs + istOffsetMs);
    const day = istNow.getUTCDay(); // 0=Sun..6=Sat
    const secsOfDay =
      istNow.getUTCHours() * 3600 + istNow.getUTCMinutes() * 60 + istNow.getUTCSeconds();

    const preOpenStart = 9 * 3600;
    const regularStart = 9 * 3600 + 15 * 60;
    const regularEnd = 15 * 3600 + 30 * 60;
    const closingEnd = 16 * 3600;

    let activeWindow: "PRE_OPEN" | "REGULAR" | "CLOSING" | "CLOSED" = "CLOSED";
    let countdown = "—";
    const fmtHMS = (totalSec: number) => {
      const s = Math.max(0, Math.floor(totalSec));
      const h = Math.floor(s / 3600);
      const m = Math.floor((s % 3600) / 60);
      const sec = s % 60;
      return h > 0 ? `${h}h ${m}m ${sec}s` : `${m}m ${sec}s`;
    };
    const fmtHM = (totalSec: number) => {
      const s = Math.max(0, Math.floor(totalSec));
      const h = Math.floor(s / 3600);
      const m = Math.floor((s % 3600) / 60);
      return h > 0 ? `${h}h ${m}m` : `${m}m`;
    };

    const isWeekday = day >= 1 && day <= 5;
    if (isWeekday && secsOfDay >= preOpenStart && secsOfDay < regularStart) {
      activeWindow = "PRE_OPEN";
      countdown = `Opens in ${fmtHMS(regularStart - secsOfDay)}`;
    } else if (isWeekday && secsOfDay >= regularStart && secsOfDay < regularEnd) {
      activeWindow = "REGULAR";
      countdown = `Closes in ${fmtHMS(regularEnd - secsOfDay)}`;
    } else {
      if (isWeekday && secsOfDay >= regularEnd && secsOfDay < closingEnd) {
        activeWindow = "CLOSING";
      }
      // Compute next weekday 09:15 IST
      let daysAhead = 0;
      if (!isWeekday || secsOfDay >= regularStart) {
        daysAhead = 1;
        while ((day + daysAhead) % 7 === 0 || (day + daysAhead) % 7 === 6) {
          daysAhead += 1;
        }
      }
      const secsUntil = daysAhead * 86400 + (regularStart - secsOfDay);
      countdown = `Next open in ${fmtHM(secsUntil)}`;
    }

    return { timeStr, dateStr, activeWindow, countdown };
  }, [nowMs]);

  const sessionState = session?.nse_equity ?? "CLOSED";
  const isOpen = sessionState === "OPEN";
  const isTransition = sessionState === "PRE_OPEN" || sessionState === "POST_CLOSE";
  const shortState = isOpen
    ? "NSE Open"
    : sessionState === "PRE_OPEN"
      ? "NSE Pre-Open"
      : sessionState === "POST_CLOSE"
        ? "NSE Post-Close"
        : session?.holiday_name
          ? "NSE Holiday"
          : "NSE Closed";
  const statusLabel = istLive ? `${shortState} · ${istLive.timeStr} IST` : `${shortState} · IST`;
  const dotClass = isOpen ? "bg-positive animate-pulse" : isTransition ? "bg-warning" : "bg-subtle";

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
                    <span className="inline-flex items-center gap-1.5 text-subtle">
                      <Clock className="size-3 text-primary" />
                      Live IST Clock
                    </span>
                    <span className="text-right font-mono text-[11px] text-foreground tabular-nums">
                      {istLive ? `${istLive.timeStr} IST` : "Asia/Kolkata"}
                    </span>
                  </div>
                  {istLive && (
                    <div className="flex items-center justify-between rounded-md border border-border/60 bg-surface px-2.5 py-1.5">
                      <span className="text-subtle">IST Date</span>
                      <span className="text-[11px] font-medium text-foreground">{istLive.dateStr}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between rounded-md border border-primary/30 bg-primary/10 px-2.5 py-1.5">
                    <span className="text-[11px] font-medium text-primary">Session Countdown</span>
                    <span className="font-mono text-[11px] font-semibold text-primary tabular-nums">
                      {istLive ? istLive.countdown : "—"}
                    </span>
                  </div>
                  <div className="space-y-1 rounded-md border border-border/60 bg-surface p-2">
                    <div className="text-[10px] font-semibold tracking-wider text-subtle uppercase">
                      NSE Equity Schedule (IST)
                    </div>
                    {(
                      [
                        { id: "PRE_OPEN", label: "Pre-Open", hours: "09:00–09:15" },
                        { id: "REGULAR", label: "Regular", hours: "09:15–15:30" },
                        { id: "CLOSING", label: "Closing", hours: "15:30–16:00" },
                      ] as const
                    ).map((slot) => {
                      const active = istLive?.activeWindow === slot.id;
                      return (
                        <div
                          key={slot.id}
                          className={
                            active
                              ? "flex items-center justify-between rounded bg-positive/15 px-2 py-1 text-[11px] font-semibold text-positive"
                              : "flex items-center justify-between rounded px-2 py-0.5 text-[11px] text-muted-foreground"
                          }
                        >
                          <span>{slot.label}</span>
                          <span className="font-mono tabular-nums">{slot.hours}</span>
                        </div>
                      );
                    })}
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
