"use client";

import * as React from "react";
import { HelpCircle } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

interface QuantTipProps {
  term: string;
  explanation: string;
}

export function QuantTip({ term, explanation }: QuantTipProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          className="inline-flex items-center gap-1 text-subtle transition-colors hover:text-primary"
          aria-label={`Explain ${term}`}
        >
          <HelpCircle className="size-3.5" />
        </button>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs border border-border bg-popover p-2.5 text-xs text-foreground shadow-lg">
        <div className="font-semibold text-primary">{term}</div>
        <p className="mt-0.5 leading-relaxed text-muted-foreground">{explanation}</p>
      </TooltipContent>
    </Tooltip>
  );
}
