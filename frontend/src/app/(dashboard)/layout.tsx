"use client";

import * as React from "react";

import { AppHeader } from "@/components/layout/app-header";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { GuideDrawer } from "@/components/layout/guide-drawer";
import { SearchDialog } from "@/components/layout/search-dialog";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <SidebarProvider defaultOpen>
      <AppSidebar />
      <SidebarInset className="min-w-0 bg-background">
        <AppHeader />
        <main className="mx-auto w-full max-w-[1480px] flex-1 px-5 py-6 sm:px-8">{children}</main>
        <SearchDialog />
        <GuideDrawer />
      </SidebarInset>
    </SidebarProvider>
  );
}
