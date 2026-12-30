"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Check, ChevronsUpDown, Compass, Layers } from "lucide-react";

import { BrandLogo } from "@/components/layout/brand-logo";
import { useQuantEdge } from "@/components/providers/quantedge-store";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import { APP_NAME, APP_PHASE, APP_VERSION } from "@/constants/app";
import { NAV_GROUPS } from "@/constants/navigation";
import { getScreenGuide } from "@/constants/screen-guides";

export function AppSidebar() {
  const pathname = usePathname();
  const { state } = useSidebar();
  const {
    workspaces,
    activeWorkspace,
    setActiveWorkspaceId,
    unreadCount,
    experienceMode,
    hasPermission,
    setGuideOpen,
  } = useQuantEdge();
  const activeGuide = getScreenGuide(pathname);

  return (
    <Sidebar collapsible="icon" className="border-r border-sidebar-border bg-sidebar">
      <SidebarHeader className="border-b border-sidebar-border px-3 py-3">
        <Link href="/command-center" className="flex items-center gap-2.5 overflow-hidden px-0.5">
          <BrandLogo />
          <div className="min-w-0 flex-1 group-data-[collapsible=icon]:hidden">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-sm font-semibold tracking-tight text-foreground">
                {APP_NAME}
              </span>
              <span className="rounded bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold tracking-wider text-primary">
                v{APP_VERSION.slice(0, 3)}
              </span>
            </div>
            <p className="truncate text-[11px] text-subtle">Quant Intelligence</p>
          </div>
        </Link>

        {/* Workspace selector */}
        <div className="mt-2 group-data-[collapsible=icon]:mt-1">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md border border-border/80 bg-surface/80 px-2.5 py-1.5 text-left text-xs transition-all duration-150 hover:border-primary/45 hover:bg-surface-2 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0"
                title={`Workspace: ${activeWorkspace.name}`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <Layers className="size-3.5 shrink-0 text-primary" />
                  <span className="truncate font-medium text-foreground group-data-[collapsible=icon]:hidden">
                    {activeWorkspace.name}
                  </span>
                </span>
                <ChevronsUpDown className="size-3.5 shrink-0 text-subtle group-data-[collapsible=icon]:hidden" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-56 bg-popover border-border">
              <DropdownMenuLabel className="text-[11px] font-semibold tracking-wider text-subtle uppercase">
                Switch Workspace
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              {workspaces.map((ws) => (
                <DropdownMenuItem
                  key={ws.id}
                  onClick={() => setActiveWorkspaceId(ws.id)}
                  className="flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium text-foreground">{ws.name}</div>
                    <div className="text-[11px] text-subtle">
                      {ws.kind} · {ws.members} {ws.members === 1 ? "member" : "members"}
                    </div>
                  </div>
                  {ws.id === activeWorkspace.id && <Check className="size-3.5 text-primary" />}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </SidebarHeader>

      <SidebarContent className="scrollbar-thin gap-1 py-2">
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter(
            (item) =>
              hasPermission(item.requiredPermission) &&
              (!item.modes || item.modes.includes(experienceMode)),
          );
          if (visibleItems.length === 0) return null;
          return (
            <SidebarGroup key={group.label} className="py-1.5">
              <SidebarGroupLabel className="px-3 text-[10px] font-semibold tracking-[0.1em] text-subtle">
                {group.label}
              </SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {visibleItems.map((item) => {
                    const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                    const Icon = item.icon;
                    const showUnread = item.href === "/notifications" && unreadCount > 0;
                    return (
                      <SidebarMenuItem key={item.href}>
                        <SidebarMenuButton
                          asChild
                          isActive={active}
                          tooltip={item.title}
                          className="h-8 gap-2.5 rounded-md px-2.5 text-[13px] font-medium transition-all duration-150 hover:bg-surface-2/80 hover:text-foreground data-[active=true]:bg-surface-2 data-[active=true]:text-foreground data-[active=true]:shadow-[inset_2px_0_0_0_var(--primary)] [&>svg]:transition-colors [&:hover>svg]:text-primary"
                        >
                          <Link href={item.href}>
                            <Icon className={active ? "size-4 text-primary" : "size-4 text-muted-foreground"} />
                            <span className="truncate">{item.title}</span>
                          </Link>
                        </SidebarMenuButton>
                        {showUnread && state === "expanded" && (
                          <SidebarMenuBadge className="rounded-full bg-primary/15 px-1.5 text-[10px] font-semibold text-primary">
                            {unreadCount}
                          </SidebarMenuBadge>
                        )}
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          );
        })}
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border px-2.5 py-2.5">
        <button
          type="button"
          onClick={() => setGuideOpen(true)}
          title={`How to Use: ${activeGuide.title}`}
          className="flex w-full cursor-pointer items-center gap-2 rounded-md border border-primary/35 bg-primary/10 px-2.5 py-2 text-left transition-all duration-150 hover:border-primary/55 hover:bg-primary/20 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0"
        >
          <Compass className="size-4 shrink-0 text-primary" />
          <div className="min-w-0 flex-1 group-data-[collapsible=icon]:hidden">
            <div className="text-[11px] font-semibold text-foreground">How to Use This Page</div>
            <div className="truncate text-[10px] text-primary">{activeGuide.title} guide</div>
          </div>
          <ArrowRight className="size-3.5 shrink-0 text-primary group-data-[collapsible=icon]:hidden" />
        </button>

        <div className="mt-2 rounded-md border border-border/70 bg-surface/70 px-2.5 py-2 group-data-[collapsible=icon]:hidden">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-medium text-foreground">Paper Trading</span>
            <Link
              href="/guide"
              className="inline-flex items-center gap-0.5 text-[10px] font-medium text-primary hover:underline"
            >
              Full Playbook
              <ArrowRight className="size-2.5" />
            </Link>
          </div>
          <p className="mt-0.5 text-[10px] text-subtle">{APP_PHASE}</p>
        </div>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
