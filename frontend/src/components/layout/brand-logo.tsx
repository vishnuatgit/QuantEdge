import * as React from "react";
import { cn } from "@/lib/utils";

export function BrandLogo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("size-7 shrink-0", className)}
      aria-hidden="true"
    >
      <rect width="32" height="32" rx="7" fill="#131F30" stroke="#27364B" strokeWidth="1.2" />
      <path
        d="M7 21.5L12.5 16L16.5 19L24.5 10.5"
        stroke="#54D6C4"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M20 10.5H24.5V15"
        stroke="#54D6C4"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="12.5" cy="16" r="1.7" fill="#7194FF" />
      <circle cx="16.5" cy="19" r="1.7" fill="#7194FF" />
    </svg>
  );
}
