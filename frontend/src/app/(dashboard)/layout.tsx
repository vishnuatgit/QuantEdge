"use client";

import * as React from "react";
import { usePathname } from "next/navigation";

import { AppHeader } from "@/components/layout/app-header";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { BeginnerContextBanner } from "@/components/layout/beginner-context-banner";
import { GuideDrawer } from "@/components/layout/guide-drawer";
import { MarketTickerTape } from "@/components/layout/market-ticker-tape";
import { QuickTradeDrawer } from "@/components/layout/quick-trade-drawer";
import { ScrollExperience } from "@/components/layout/scroll-experience";
import { SearchDialog } from "@/components/layout/search-dialog";
import { ShortcutsDialog } from "@/components/layout/shortcuts-dialog";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [quickTradeOpen, setQuickTradeOpen] = React.useState(false);
  const [shortcutsOpen, setShortcutsOpen] = React.useState(false);

  return (
    <TooltipProvider delayDuration={200}>
      <SidebarProvider defaultOpen>
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-primary-foreground focus:shadow-lg"
        >
          Skip to main content
        </a>
        <AppSidebar />
        <SidebarInset className="min-w-0 bg-background">
          <AppHeader
            onOpenQuickTrade={() => setQuickTradeOpen(true)}
            onOpenShortcuts={() => setShortcutsOpen(true)}
          />
          <MarketTickerTape />
          <main
            id="main-content"
            tabIndex={-1}
            className="mx-auto w-full max-w-[1480px] flex-1 px-5 py-6 outline-none sm:px-8"
          >
            <BeginnerContextBanner />
            <div key={pathname} className="qe-fade-in">{children}</div>
          </main>
          <ScrollExperience />
          <SearchDialog />
          <GuideDrawer />
          <QuickTradeDrawer open={quickTradeOpen} onOpenChange={setQuickTradeOpen} />
          <ShortcutsDialog
            open={shortcutsOpen}
            onOpenChange={setShortcutsOpen}
            onOpenQuickTrade={() => setQuickTradeOpen(true)}
          />
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  );
}
