"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, CheckCheck, MailOpen, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/layout/page-header";
import { useQuantEdge } from "@/components/providers/quantedge-store";
import { EmptyState } from "@/components/shared/states";
import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { quantEdgeApi } from "@/lib/api-client";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";

interface NotifItem {
  id: string;
  category: string;
  severity: string;
  title: string;
  message: string;
  href: string | null;
  read: boolean;
  timestamp: string;
}

const SEVERITY_TONE: Record<string, StatusTone> = {
  info: "info",
  success: "positive",
  warning: "warning",
  critical: "negative",
};

export default function NotificationsPage() {
  const { activeWorkspace, activeUserId } = useQuantEdge();
  const [items, setItems] = React.useState<NotifItem[]>([]);
  const [category, setCategory] = React.useState("all");
  const [unreadOnly, setUnreadOnly] = React.useState(false);

  const loadAll = React.useCallback(async () => {
    try {
      const res = await quantEdgeApi.listNotifications();
      setItems(res.notifications);
    } catch {
      // Offline graceful ignore
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    quantEdgeApi
      .listNotifications()
      .then((res) => {
        if (active) setItems(res.notifications);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [activeWorkspace.id, activeUserId]);

  const unreadCount = items.filter((n) => !n.read).length;
  const filtered = items.filter((n) => {
    if (category !== "all" && n.category !== category) return false;
    if (unreadOnly && n.read) return false;
    return true;
  });

  const handleToggleRead = async (n: NotifItem) => {
    try {
      await quantEdgeApi.markNotificationRead(n.id, !n.read);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update notification");
    }
  };

  const handleMarkAll = async () => {
    try {
      await quantEdgeApi.markAllNotificationsRead();
      toast.success("All notifications marked as read");
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update notifications");
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await quantEdgeApi.deleteNotification(id);
      await loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to dismiss notification");
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Notifications"
        description={`Workspace-persisted alerts including live paper order fills, risk breaches and kill-switch events (${activeWorkspace.name}).`}
        badge={<StatusBadge label={`${unreadCount} Unread`} tone={unreadCount > 0 ? "brand" : "neutral"} />}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => void loadAll()}>
              <RefreshCw className="size-3.5" />
              Refresh
            </Button>
            <Button variant={unreadOnly ? "default" : "outline"} size="sm" onClick={() => setUnreadOnly((u) => !u)}>
              Unread Only
            </Button>
            <Button variant="outline" size="sm" disabled={unreadCount === 0} onClick={() => void handleMarkAll()}>
              <CheckCheck className="size-3.5" />
              Mark All Read
            </Button>
          </>
        }
      />

      <div
        role="group"
        aria-label="Filter notifications by category"
        className="inline-flex min-h-9 flex-wrap items-center gap-1 rounded-lg bg-surface-2 p-1"
      >
        {[
          { value: "all", label: `All (${items.length})` },
          { value: "strategy", label: "Strategy Alerts" },
          { value: "market", label: "Market Alerts" },
          { value: "risk", label: "Risk Alerts" },
          { value: "system", label: "System" },
        ].map((item) => {
          const active = category === item.value;
          return (
            <button
              key={item.value}
              type="button"
              aria-pressed={active}
              onClick={() => setCategory(item.value)}
              className={`inline-flex h-7 shrink-0 items-center rounded-md px-2.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                active
                  ? "bg-surface text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <EmptyState title="No notifications to show" description="Alerts appear automatically when orders fill, risk limits trigger, or system events occur." />
      ) : (
        <div className="space-y-2.5">
          {filtered.map((n) => (
            <div
              key={n.id}
              className={cn(
                "flex flex-col gap-2 rounded-lg border bg-card px-4 py-3 sm:flex-row sm:items-start sm:justify-between",
                n.read ? "border-border/60 opacity-80" : "border-primary/35",
              )}
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge label={n.category.toUpperCase()} tone={SEVERITY_TONE[n.severity] ?? "info"} dot={!n.read} />
                  <span className="text-sm font-semibold text-foreground">{n.title}</span>
                  <span className="text-[11px] text-subtle num">{formatDateTime(n.timestamp)}</span>
                </div>
                <p className="text-xs text-muted-foreground">{n.message}</p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {n.href && (
                  <Button variant="ghost" size="xs" asChild>
                    <Link href={n.href}>
                      Open
                      <ArrowUpRight className="size-3.5" />
                    </Link>
                  </Button>
                )}
                <Button variant="ghost" size="icon-xs" onClick={() => void handleToggleRead(n)} aria-label="Toggle read">
                  <MailOpen className="size-3.5 text-muted-foreground" />
                </Button>
                <Button variant="ghost" size="icon-xs" onClick={() => void handleDelete(n.id)} aria-label="Delete">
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
