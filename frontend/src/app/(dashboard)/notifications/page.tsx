"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, CheckCheck, MailOpen, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/layout/page-header";
import { useQuantEdge } from "@/components/providers/quantedge-store";
import { EmptyState } from "@/components/shared/states";
import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { NotificationCategory, NotificationSeverity } from "@/types";

const SEVERITY_TONE: Record<NotificationSeverity, StatusTone> = {
  info: "info",
  success: "positive",
  warning: "warning",
  critical: "negative",
};

export default function NotificationsPage() {
  const {
    notifications,
    unreadCount,
    markNotificationRead,
    markAllNotificationsRead,
    dismissNotification,
  } = useQuantEdge();

  const [category, setCategory] = React.useState<"all" | NotificationCategory>("all");
  const [unreadOnly, setUnreadOnly] = React.useState(false);

  const filtered = React.useMemo(
    () =>
      notifications.filter((n) => {
        if (category !== "all" && n.category !== category) return false;
        if (unreadOnly && n.read) return false;
        return true;
      }),
    [notifications, category, unreadOnly],
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Notifications"
        description="Strategy alerts, market events, risk threshold notices and system notifications."
        badge={<StatusBadge label={`${unreadCount} Unread`} tone={unreadCount > 0 ? "brand" : "neutral"} />}
        actions={
          <>
            <Button
              variant={unreadOnly ? "default" : "outline"}
              size="sm"
              onClick={() => setUnreadOnly((u) => !u)}
            >
              Unread Only
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={unreadCount === 0}
              onClick={() => {
                markAllNotificationsRead();
                toast.success("All notifications marked as read");
              }}
            >
              <CheckCheck className="size-3.5" />
              Mark All Read
            </Button>
          </>
        }
      />

      <Tabs
        value={category}
        onValueChange={(v) => setCategory(v as "all" | NotificationCategory)}
      >
        <TabsList className="bg-surface-2">
          <TabsTrigger value="all" className="text-xs">
            All ({notifications.length})
          </TabsTrigger>
          <TabsTrigger value="strategy" className="text-xs">
            Strategy Alerts
          </TabsTrigger>
          <TabsTrigger value="market" className="text-xs">
            Market Alerts
          </TabsTrigger>
          <TabsTrigger value="risk" className="text-xs">
            Risk Alerts
          </TabsTrigger>
          <TabsTrigger value="system" className="text-xs">
            System
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {filtered.length === 0 ? (
        <EmptyState
          title="No notifications in this view"
          description="You are all caught up for the selected category."
        />
      ) : (
        <div className="divide-y divide-border rounded-lg border border-border bg-card">
          {filtered.map((n) => (
            <div
              key={n.id}
              className={cn(
                "flex flex-col gap-3 px-4 py-3.5 transition-colors sm:flex-row sm:items-start sm:justify-between",
                !n.read && "bg-surface-2/40",
              )}
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  {!n.read && <span className="size-2 rounded-full bg-primary" />}
                  <span className="text-xs font-semibold text-foreground">{n.title}</span>
                  <StatusBadge
                    label={n.category.toUpperCase()}
                    tone={SEVERITY_TONE[n.severity]}
                  />
                  <span className="text-[11px] text-subtle num">
                    {formatDateTime(n.timestamp)}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">{n.message}</p>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {n.href && (
                  <Button variant="outline" size="xs" asChild>
                    <Link href={n.href}>
                      Inspect
                      <ArrowUpRight className="size-3" />
                    </Link>
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => markNotificationRead(n.id, !n.read)}
                >
                  <MailOpen className="size-3.5" />
                  {n.read ? "Mark Unread" : "Mark Read"}
                </Button>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  onClick={() => {
                    dismissNotification(n.id);
                    toast.info("Notification dismissed");
                  }}
                  aria-label="Dismiss notification"
                >
                  <Trash2 className="size-3.5 text-subtle hover:text-negative" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
