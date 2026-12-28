"use client";

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, Home, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-[60vh] items-center justify-center p-6">
      <div className="w-full max-w-md rounded-lg border border-negative/30 bg-card p-6 text-center shadow-lg">
        <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-negative/15 text-negative">
          <AlertTriangle className="size-5" />
        </div>
        <h2 className="mt-4 text-base font-semibold text-foreground">
          Something went wrong in this module
        </h2>
        <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
          {error.message || "An unexpected client error occurred. Your paper account ledger is safe."}
        </p>
        <div className="mt-5 flex items-center justify-center gap-2.5">
          <Button variant="outline" size="sm" onClick={reset}>
            <RotateCcw className="size-3.5" />
            Try Again
          </Button>
          <Button size="sm" asChild>
            <Link href="/command-center">
              <Home className="size-3.5" />
              Command Center
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
