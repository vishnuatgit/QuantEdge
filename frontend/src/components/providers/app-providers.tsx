"use client";

import * as React from "react";
import { Toaster } from "sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QuantEdgeProvider } from "@/components/providers/quantedge-store";

export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <TooltipProvider delayDuration={150}>
      <QuantEdgeProvider>
        {children}
        <Toaster
          theme="dark"
          position="bottom-right"
          toastOptions={{
            style: {
              background: "#19263a",
              color: "#f4f7fb",
              border: "1px solid #27364b",
            },
          }}
        />
      </QuantEdgeProvider>
    </TooltipProvider>
  );
}
