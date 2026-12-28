"use client";

import * as React from "react";
import { Info } from "lucide-react";

import { AppHeader } from "@/components/layout/app-header";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { SearchDialog } from "@/components/layout/search-dialog";
import { useQuantEdge } from "@/components/providers/quantedge-store";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { DEMO_AS_OF_LABEL } from "@/constants/app";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { settings } = useQuantEdge();

  return (
    <SidebarProvider defaultOpen>
      <AppSidebar />
      <SidebarInset className="min-w-0 bg-background">
        <AppHeader />
        {settings.showDemoBanner && (
          <div className="flex items-center justify-between gap-2 border-b border-border/70 bg-surface/75 px-4 py-1.5 text-[11px] text-muted-foreground">
            <div className="flex items-center gap-2 truncate">
              <Info className="size-3.5 shrink-0 text-primary" />
              <span className="truncate">
                <strong className="font-semibold text-foreground">SIMULATED PAPER ENVIRONMENT</strong>{" "}
                — ₹10,00,000 INR Paper Account · NSE &amp; BSE India · Snapshot {DEMO_AS_OF_LABEL} ·
                No live brokerage orders.
              </span>
            </div>
            <span className="hidden shrink-0 rounded bg-primary/12 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-primary md:inline">
              QUANTEDGE 2.0
            </span>
          </div>
        )}
        <main className="mx-auto w-full max-w-[1600px] flex-1 px-4 py-5 sm:px-6">{children}</main>
        <SearchDialog />
      </SidebarInset>
    </SidebarProvider>
  );
}
