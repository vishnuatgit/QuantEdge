"use client";

import * as React from "react";
import { HelpCircle, Keyboard, Search, ShieldAlert, UserCheck } from "lucide-react";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { APP_NAME, APP_PHASE, APP_VERSION, DEMO_AS_OF_LABEL, DEMO_DISCLAIMER } from "@/constants/app";
import { DEMO_PERSONAS, MARKET_SESSIONS } from "@/constants/navigation";

export function AppHeader() {
  const {
    setSearchOpen,
    experienceMode,
    setExperienceMode,
    activeUserId,
    setActiveUserId,
    activeRoleId,
  } = useQuantEdge();
  const [helpOpen, setHelpOpen] = React.useState(false);

  return (
    <>
      <header className="sticky top-0 z-30 flex h-13 shrink-0 items-center justify-between gap-3 border-b border-border bg-sidebar/95 px-3 backdrop-blur sm:px-4">
        {/* Left: Sidebar trigger + Breadcrumbs */}
        <div className="flex min-w-0 items-center gap-2">
          <SidebarTrigger className="size-8 text-muted-foreground hover:text-foreground" />
          <Separator orientation="vertical" className="h-4 bg-border" />
          <div className="min-w-0 truncate">
            <Breadcrumbs />
          </div>
        </div>

        {/* Right: Experience Mode + Demo RBAC Persona + Search + Market Status + Notifications */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <div
            className="hidden items-center rounded-md border border-border bg-surface p-0.5 lg:inline-flex"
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

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="hidden h-8 gap-1.5 border-border bg-surface px-2.5 text-xs text-muted-foreground hover:bg-surface-2 hover:text-foreground md:inline-flex"
                title="Switch demonstration RBAC persona"
              >
                <UserCheck className="size-3.5 text-primary" />
                <span className="max-w-[115px] truncate font-mono text-[11px] text-foreground">
                  {activeRoleId}
                </span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64 border-border bg-popover">
              <DropdownMenuLabel className="text-[10px] font-semibold tracking-wider text-subtle uppercase">
                Demo RBAC Persona Switcher
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              {DEMO_PERSONAS.map((p) => (
                <DropdownMenuItem
                  key={p.id}
                  onClick={() => {
                    setActiveUserId(p.id);
                    setExperienceMode(p.mode);
                    toast.info(`Switched persona to ${p.label} (server-enforced RBAC)`);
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
          <Button
            variant="outline"
            size="sm"
            onClick={() => setSearchOpen(true)}
            className="h-8 gap-2 border-border bg-surface px-2.5 text-xs text-muted-foreground hover:bg-surface-2 hover:text-foreground"
          >
            <Search className="size-3.5" />
            <span className="hidden md:inline">Search QuantEdge...</span>
            <kbd className="hidden rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px] text-subtle sm:inline">
              ⌘K
            </kbd>
          </Button>

          {/* Market status popover */}
          <Popover>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="hidden h-8 gap-2 border-border bg-surface px-2.5 text-xs text-muted-foreground hover:bg-surface-2 hover:text-foreground sm:inline-flex"
              >
                <span className="size-2 rounded-full bg-warning" />
                <span>Simulated · {DEMO_AS_OF_LABEL}</span>
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-72 border-border bg-popover p-3">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-foreground">Market Sessions (Demo)</span>
                  <span className="rounded bg-warning/15 px-1.5 py-0.5 text-[10px] font-semibold text-warning">
                    FROZEN SNAPSHOT
                  </span>
                </div>
                <div className="space-y-1.5">
                  {MARKET_SESSIONS.map((s) => (
                    <div
                      key={s.venue}
                      className="flex items-center justify-between rounded-md border border-border/60 bg-surface px-2.5 py-1.5 text-xs"
                    >
                      <div>
                        <div className="font-medium text-foreground">{s.label}</div>
                        <div className="text-[10px] text-subtle">{s.hours}</div>
                      </div>
                      <span
                        className={
                          s.status === "open"
                            ? "inline-flex items-center gap-1 text-[11px] font-medium text-positive"
                            : "inline-flex items-center gap-1 text-[11px] font-medium text-subtle"
                        }
                      >
                        <span
                          className={
                            s.status === "open"
                              ? "size-1.5 rounded-full bg-positive"
                              : "size-1.5 rounded-full bg-subtle"
                          }
                        />
                        {s.status === "open" ? "Open (Sim)" : "Closed (Sim)"}
                      </span>
                    </div>
                  ))}
                </div>
                <p className="text-[11px] leading-relaxed text-subtle">
                  Snapshot frozen as of {DEMO_AS_OF_LABEL}. No live exchange feeds are connected in
                  Phase 1.
                </p>
              </div>
            </PopoverContent>
          </Popover>

          <NotificationPanel />

          <Button
            variant="ghost"
            size="icon"
            onClick={() => setHelpOpen(true)}
            className="size-8 text-muted-foreground hover:text-foreground"
            aria-label="Help and shortcuts"
          >
            <HelpCircle className="size-4" />
          </Button>

          <UserMenu />
        </div>
      </header>

      <Dialog open={helpOpen} onOpenChange={setHelpOpen}>
        <DialogContent className="border-border bg-surface sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <Keyboard className="size-4 text-primary" />
              {APP_NAME} Help & Keyboard Shortcuts
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              {APP_PHASE} · v{APP_VERSION}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 text-xs">
            <div className="rounded-md border border-warning/30 bg-warning/10 p-3 text-warning">
              <div className="flex items-center gap-1.5 font-semibold">
                <ShieldAlert className="size-3.5" />
                Simulated Prototype Notice
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-foreground/90">
                {DEMO_DISCLAIMER}
              </p>
            </div>

            <div className="space-y-2">
              <div className="eyebrow">Shortcuts</div>
              <div className="grid grid-cols-2 gap-2">
                <div className="flex items-center justify-between rounded border border-border bg-surface-2 px-2.5 py-1.5">
                  <span className="text-muted-foreground">Global Search</span>
                  <kbd className="rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px]">
                    Ctrl / ⌘ + K
                  </kbd>
                </div>
                <div className="flex items-center justify-between rounded border border-border bg-background/50 px-2.5 py-1.5">
                  <span className="text-muted-foreground">Toggle Sidebar</span>
                  <kbd className="rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px]">
                    Ctrl / ⌘ + B
                  </kbd>
                </div>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
