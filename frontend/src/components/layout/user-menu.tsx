"use client";

import * as React from "react";
import Link from "next/link";
import { BookOpen, Database, LogIn, LogOut, Settings, ShieldCheck, User } from "lucide-react";
import { toast } from "sonner";

import { useQuantEdge } from "@/components/providers/quantedge-store";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function UserMenu() {
  const { settings, activeWorkspace, authMode, isAuthenticated, logoutSession } = useQuantEdge();
  const initials = settings.displayName
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="flex shrink-0 items-center gap-2 rounded-md border border-transparent px-1.5 py-1 text-left transition-colors hover:border-border hover:bg-surface-2"
          aria-label="User profile menu"
        >
          <Avatar className="size-7 shrink-0 border border-border">
            <AvatarFallback className="bg-surface-2 text-[11px] font-semibold text-primary">
              {initials}
            </AvatarFallback>
          </Avatar>
          <div className="hidden max-w-[132px] text-left xl:block">
            <div className="truncate whitespace-nowrap text-xs font-medium leading-tight text-foreground">
              {settings.displayName}
            </div>
            <div className="truncate whitespace-nowrap text-[10px] leading-tight text-subtle">
              {settings.role}
            </div>
          </div>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60 border-border bg-popover">
        <DropdownMenuLabel className="space-y-0.5">
          <div className="text-xs font-semibold text-foreground">{settings.displayName}</div>
          <div className="text-[11px] font-normal text-subtle">{settings.email}</div>
          <div className="pt-1 text-[10px] font-medium text-primary">
            Workspace: {activeWorkspace.name}
          </div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/settings" className="flex items-center gap-2 text-xs">
            <User className="size-3.5 text-muted-foreground" />
            Profile & Preferences
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/data-sources" className="flex items-center gap-2 text-xs">
            <Database className="size-3.5 text-muted-foreground" />
            Data Sources
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/journal" className="flex items-center gap-2 text-xs">
            <BookOpen className="size-3.5 text-muted-foreground" />
            Trading Journal
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/settings" className="flex items-center gap-2 text-xs">
            <Settings className="size-3.5 text-muted-foreground" />
            Platform Settings
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/login" className="flex items-center gap-2 text-xs">
            <LogIn className="size-3.5 text-primary" />
            {isAuthenticated ? "Switch Account / Sign In" : "Sign In / Create Account"}
          </Link>
        </DropdownMenuItem>
        {isAuthenticated && (
          <DropdownMenuItem
            onClick={() => {
              void logoutSession().then(() => toast.info("Signed out — session revoked"));
            }}
            className="flex items-center gap-2 text-xs text-negative focus:text-negative"
          >
            <LogOut className="size-3.5" />
            Sign Out (Revoke Session)
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <div className="flex items-center gap-2 px-2 py-1.5 text-[11px] text-subtle">
          <ShieldCheck className={authMode === "jwt" ? "size-3.5 text-positive" : "size-3.5 text-warning"} />
          {authMode === "jwt" ? "Authenticated · JWT Session" : "Local Workspace Mode"}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
