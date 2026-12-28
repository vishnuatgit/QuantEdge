"use client";

import * as React from "react";
import Link from "next/link";
import { Bell, CheckCheck } from "lucide-react";

import { useQuantEdge } from "@/components/providers/quantedge-store";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { DEMO_AS_OF } from "@/constants/app";
import { formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";

const SEVERITY_DOT: Record<string, string> = {
  info: "bg-info",
  success: "bg-positive",
  warning: "bg-warning",
  critical: "bg-negative",
};

export function NotificationPanel() {
  const { notifications, unreadCount, markNotificationRead, markAllNotificationsRead } = useQuantEdge();
  const [open, setOpen] = React.useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative size-8 text-muted-foreground hover:text-foreground"
          aria-label="Open notifications"
        >
          <Bell className="size-4" />
          {unreadCount > 0 && (
            <span className="absolute top-1 right-1 flex size-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-60" />
              <span className="relative inline-flex size-2 rounded-full bg-primary" />
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 border-border bg-popover p-0 sm:w-96">
        <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-foreground">Notifications</span>
            {unreadCount > 0 && (
              <span className="rounded-full bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                {unreadCount} new
              </span>
            )}
          </div>
          <Button
            variant="ghost"
            size="xs"
            onClick={markAllNotificationsRead}
            disabled={unreadCount === 0}
            className="text-[11px] text-muted-foreground hover:text-foreground"
          >
            <CheckCheck className="size-3" />
            Mark all read
          </Button>
        </div>

        <ScrollArea className="max-h-80">
          <div className="divide-y divide-border/70">
            {notifications.slice(0, 6).map((n) => (
              <div
                key={n.id}
                onClick={() => markNotificationRead(n.id, true)}
                className={cn(
                  "cursor-pointer px-3.5 py-2.5 transition-colors hover:bg-surface-2/80",
                  !n.read && "bg-surface/60",
                )}
              >
                <div className="flex items-start gap-2.5">
                  <span
                    className={cn("mt-1.5 size-2 shrink-0 rounded-full", SEVERITY_DOT[n.severity])}
                  />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-xs font-medium text-foreground">{n.title}</p>
                      <span className="shrink-0 text-[10px] text-subtle">
                        {formatRelative(n.timestamp, `${DEMO_AS_OF}T15:45:00+05:30`)}
                      </span>
                    </div>
                    <p className="line-clamp-2 text-[11px] text-muted-foreground">{n.message}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </ScrollArea>

        <div className="border-t border-border px-3 py-2 text-center">
          <Link
            href="/notifications"
            onClick={() => setOpen(false)}
            className="text-xs font-medium text-primary hover:underline"
          >
            View all notifications
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  );
}
