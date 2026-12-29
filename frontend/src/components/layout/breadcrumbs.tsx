"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { findNavItem } from "@/constants/navigation";

export function Breadcrumbs() {
  const pathname = usePathname();
  const current = findNavItem(pathname);

  return (
    <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 overflow-hidden text-xs whitespace-nowrap">
      <Link href="/command-center" className="shrink-0 text-subtle transition-colors hover:text-foreground">
        QuantEdge
      </Link>
      {current && (
        <>
          <ChevronRight className="hidden size-3.5 shrink-0 text-subtle/60 xl:inline" />
          <span className="hidden shrink-0 text-subtle xl:inline">{current.group}</span>
          <ChevronRight className="size-3.5 shrink-0 text-subtle/60" />
          <span className="truncate font-medium text-foreground">{current.title}</span>
        </>
      )}
    </nav>
  );
}
