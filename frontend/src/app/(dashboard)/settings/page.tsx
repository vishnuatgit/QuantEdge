"use client";

import * as React from "react";
import { RotateCcw, Save, Shield } from "lucide-react";
import { toast } from "sonner";
import { SecuritySessionsTab } from "@/components/settings/security-sessions-tab";
import { quantEdgeApi } from "@/lib/api-client";

import { PageHeader } from "@/components/layout/page-header";
import { useQuantEdge } from "@/components/providers/quantedge-store";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { APP_NAME, APP_PHASE, APP_TAGLINE, APP_VERSION, DEMO_AS_OF_LABEL } from "@/constants/app";
import type { ChartPeriod, Currency, DashboardSection, NumberLocale, TimezoneOption } from "@/types";

const DASHBOARD_SECTIONS: { key: DashboardSection; label: string }[] = [
  { key: "allocation", label: "Portfolio Allocation" },
  { key: "strategyPerformance", label: "Strategy Performance" },
  { key: "riskOverview", label: "Risk Overview" },
  { key: "strategyHealth", label: "Strategy Health" },
  { key: "marketOverview", label: "Market Overview" },
  { key: "watchlist", label: "Watchlist Snapshot" },
  { key: "recentActivity", label: "Recent Activity" },
];

export default function SettingsPage() {
  const {
    settings,
    updateSettings,
    updateDashboardSettings,
    updateNotificationSettings,
    resetSettings,
    activeWorkspace,
    activeUserId,
  } = useQuantEdge();

  React.useEffect(() => {
    let active = true;
    quantEdgeApi
      .getSettings()
      .then((res) => {
        if (!active || !res.preferences || Object.keys(res.preferences).length === 0) return;
        const p = res.preferences as Partial<typeof settings>;
        updateSettings(p);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeWorkspace.id, activeUserId]);

  const handleSaveWorkspace = async () => {
    try {
      await quantEdgeApi.patchSettings({ preferences: settings as unknown as Record<string, unknown> });
      toast.success(`Saved settings to workspace "${activeWorkspace.name}"`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save workspace settings");
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Settings"
        description={`Configure profile preferences, terminal appearance, widgets, alerts and regional formatting (${activeWorkspace.name}).`}
        badge={<StatusBadge label="Backend-Persisted" tone="brand" dot />}
        actions={
          <>
            <Button size="sm" onClick={() => void handleSaveWorkspace()}>
              <Save className="size-3.5" />
              Save to Workspace
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                resetSettings();
                toast.info("Settings restored to defaults");
              }}
            >
              <RotateCcw className="size-3.5" />
              Reset Defaults
            </Button>
          </>
        }
      />

      <Tabs defaultValue="general" className="space-y-4">
        <TabsList className="flex-wrap bg-surface-2">
          <TabsTrigger value="general" className="text-xs">
            General
          </TabsTrigger>
          <TabsTrigger value="appearance" className="text-xs">
            Appearance
          </TabsTrigger>
          <TabsTrigger value="dashboard" className="text-xs">
            Dashboard
          </TabsTrigger>
          <TabsTrigger value="notifications" className="text-xs">
            Notifications
          </TabsTrigger>
          <TabsTrigger value="regional" className="text-xs">
            Regional
          </TabsTrigger>
          <TabsTrigger value="security" className="gap-1.5 text-xs">
            <Shield className="size-3.5" />
            Security &amp; Sessions
          </TabsTrigger>
          <TabsTrigger value="about" className="text-xs">
            Application Info
          </TabsTrigger>
        </TabsList>

        <TabsContent value="general">
          <Card className="border-border bg-card">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold">General Profile</CardTitle>
              <CardDescription className="text-xs">
                Displayed across the sidebar, header and research notes (prototype only)
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="set-display-name" className="text-xs">Display Name</Label>
                <Input
                  id="set-display-name"
                  value={settings.displayName}
                  onChange={(e) => updateSettings({ displayName: e.target.value })}
                  className="h-8 bg-surface-2 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="set-email" className="text-xs">Email</Label>
                <Input
                  id="set-email"
                  value={settings.email}
                  onChange={(e) => updateSettings({ email: e.target.value })}
                  className="h-8 bg-surface-2 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="set-org" className="text-xs">Organization</Label>
                <Input
                  id="set-org"
                  value={settings.organization}
                  onChange={(e) => updateSettings({ organization: e.target.value })}
                  className="h-8 bg-surface-2 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="set-role" className="text-xs">Role</Label>
                <Input
                  id="set-role"
                  value={settings.role}
                  onChange={(e) => updateSettings({ role: e.target.value })}
                  className="h-8 bg-surface-2 text-xs"
                />
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="appearance">
          <Card className="border-border bg-card">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold">Appearance &amp; Density</CardTitle>
              <CardDescription className="text-xs">
                Customize the dark institutional terminal accent and information density
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-xs">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="text-xs">Primary Accent</Label>
                  <Select
                    value={settings.accent}
                    onValueChange={(v) => {
                      updateSettings({ accent: v as "teal" | "blue" });
                      toast.success(`Switched accent to ${v}`);
                    }}
                  >
                    <SelectTrigger aria-label="Primary accent color" className="h-8 bg-surface-2 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="teal">Quant Teal (#54D6C4)</SelectItem>
                      <SelectItem value="blue">Institutional Blue (#7194FF)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">Table &amp; Panel Density</Label>
                  <Select
                    value={settings.density}
                    onValueChange={(v) =>
                      updateSettings({ density: v as "comfortable" | "compact" })
                    }
                  >
                    <SelectTrigger aria-label="Table and panel density" className="h-8 bg-surface-2 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="comfortable">Comfortable</SelectItem>
                      <SelectItem value="compact">Compact Terminal</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-md border border-border/60 bg-surface-2/40 px-3 py-2.5">
                <div>
                  <div className="font-medium text-foreground">Reduce Motion</div>
                  <div className="text-[11px] text-subtle">Disable subtle UI transitions</div>
                </div>
                <Switch
                  aria-label="Reduce Motion"
                  checked={settings.reduceMotion}
                  onCheckedChange={(reduceMotion) => updateSettings({ reduceMotion })}
                />
              </div>

              <div className="flex items-center justify-between rounded-md border border-border/60 bg-surface-2/40 px-3 py-2.5">
                <div>
                  <div className="font-medium text-foreground">Show Demo / Simulated Banner</div>
                  <div className="text-[11px] text-subtle">
                    Keep the top reminder strip visible across pages
                  </div>
                </div>
                <Switch
                  aria-label="Show Demo or Simulated Banner"
                  checked={settings.showDemoBanner}
                  onCheckedChange={(showDemoBanner) => updateSettings({ showDemoBanner })}
                />
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="dashboard">
          <Card className="border-border bg-card">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold">Command Center Preferences</CardTitle>
              <CardDescription className="text-xs">
                Default chart horizon and visible dashboard panels
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-xs">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="text-xs">Default Equity Curve Period</Label>
                  <Select
                    value={settings.dashboard.defaultPeriod}
                    onValueChange={(v) =>
                      updateDashboardSettings({ defaultPeriod: v as ChartPeriod })
                    }
                  >
                    <SelectTrigger aria-label="Default equity curve period" className="h-8 bg-surface-2 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(["1D", "1W", "1M", "3M", "6M", "1Y", "ALL"] as ChartPeriod[]).map((p) => (
                        <SelectItem key={p} value={p}>
                          {p}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex items-center justify-between rounded-md border border-border/60 bg-surface-2/40 px-3 py-2">
                  <div>
                    <div className="font-medium text-foreground">Overlay NIFTY 50 Benchmark</div>
                    <div className="text-[11px] text-subtle">Show benchmark line by default</div>
                  </div>
                  <Switch
                    aria-label="Overlay NIFTY 50 Benchmark"
                    checked={settings.dashboard.showBenchmark}
                    onCheckedChange={(showBenchmark) =>
                      updateDashboardSettings({ showBenchmark })
                    }
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="eyebrow">Visible Command Center Modules</div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {DASHBOARD_SECTIONS.map((sec) => (
                    <div
                      key={sec.key}
                      className="flex items-center justify-between rounded-md border border-border/60 bg-surface-2/40 px-3 py-2"
                    >
                      <span className="text-foreground">{sec.label}</span>
                      <Switch
                        aria-label={`Show ${sec.label}`}
                        checked={settings.dashboard.sections[sec.key]}
                        onCheckedChange={(checked) =>
                          updateDashboardSettings({
                            sections: {
                              ...settings.dashboard.sections,
                              [sec.key]: checked,
                            },
                          })
                        }
                      />
                    </div>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="notifications">
          <Card className="border-border bg-card">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold">Alert &amp; Notification Channels</CardTitle>
              <CardDescription className="text-xs">
                Control which alert categories surface in the notification center
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs">
              {(
                [
                  { key: "strategy", label: "Strategy Signals & Execution Alerts" },
                  { key: "market", label: "Market Regime & Index Alerts" },
                  { key: "risk", label: "Risk Limits & Drawdown Warnings" },
                  { key: "system", label: "System & Reconciliation Notices" },
                  { key: "desktop", label: "In-App Toast Notifications" },
                ] as const
              ).map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between rounded-md border border-border/60 bg-surface-2/40 px-3 py-2.5"
                >
                  <span className="font-medium text-foreground">{item.label}</span>
                  <Switch
                    aria-label={item.label}
                    checked={settings.notifications[item.key]}
                    onCheckedChange={(checked) =>
                      updateNotificationSettings({ [item.key]: checked })
                    }
                  />
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="regional">
          <Card className="border-border bg-card">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold">Regional, Currency &amp; Timezone</CardTitle>
              <CardDescription className="text-xs">
                Default portfolio display currency is INR; switch to USD to preview converted values
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="settings-base-currency" className="text-xs">Portfolio Display Currency</Label>
                <Select
                  value={settings.baseCurrency}
                  onValueChange={(v) => {
                    updateSettings({ baseCurrency: v as Currency });
                    toast.success(`Portfolio currency updated to ${v}`);
                  }}
                >
                  <SelectTrigger id="settings-base-currency" className="h-8 bg-surface-2 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="INR">INR (₹) — Default</SelectItem>
                    <SelectItem value="USD">USD ($) — Converted</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Number Grouping Locale</Label>
                <Select
                  value={settings.numberLocale}
                  onValueChange={(v) => updateSettings({ numberLocale: v as NumberLocale })}
                >
                  <SelectTrigger aria-label="Number format locale" className="h-8 bg-surface-2 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="en-IN">Indian (Lakhs / Crores)</SelectItem>
                    <SelectItem value="en-US">International (K / M / B)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">Timezone</Label>
                <Select
                  value={settings.timezone}
                  onValueChange={(v) => updateSettings({ timezone: v as TimezoneOption })}
                >
                  <SelectTrigger aria-label="Timezone" className="h-8 bg-surface-2 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Asia/Kolkata">Asia/Kolkata (IST)</SelectItem>
                    <SelectItem value="America/New_York">America/New_York (ET)</SelectItem>
                    <SelectItem value="Europe/London">Europe/London (UK)</SelectItem>
                    <SelectItem value="Asia/Singapore">Asia/Singapore (SGT)</SelectItem>
                    <SelectItem value="UTC">UTC</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="security">
          <SecuritySessionsTab />
        </TabsContent>

        <TabsContent value="about">
          <Card className="border-border bg-card">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold">{APP_NAME} Application Info</CardTitle>
              <CardDescription className="text-xs">{APP_TAGLINE}</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-2">
              {[
                { label: "Version", val: APP_VERSION },
                { label: "Build Phase", val: APP_PHASE },
                { label: "Release Date", val: DEMO_AS_OF_LABEL },
                { label: "Stack", val: "Next.js 16 · FastAPI · SQLAlchemy/Alembic · TimescaleDB · Redis OSS" },
                { label: "Execution Engine", val: "Simulated ₹10L Paper Engine + Autonomous Worker (No Live Brokerage)" },
                { label: "Repository", val: "github.com/vishnuatgit/QuantEdge" },
              ].map((item) => (
                <div
                  key={item.label}
                  className="flex items-center justify-between rounded-md border border-border/60 bg-surface-2/40 px-3 py-2"
                >
                  <span className="text-subtle">{item.label}</span>
                  <span className="font-medium text-foreground">{item.val}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
