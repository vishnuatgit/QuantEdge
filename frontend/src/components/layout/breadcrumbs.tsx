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
    <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs">
      <Link href="/command-center" className="text-subtle transition-colors hover:text-foreground">
        QuantEdge
      </Link>
      {current && (
        <>
          <ChevronRight className="size-3.5 text-subtle/60" />
          <span className="hidden text-subtle sm:inline">{current.group}</span>
          <ChevronRight className="hidden size-3.5 text-subtle/60 sm:inline" />
          <span className="font-medium text-foreground">{current.title}</span>
        </>
      )}
    </nav>
  );
}
