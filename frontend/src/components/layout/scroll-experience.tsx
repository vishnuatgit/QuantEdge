"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { ArrowUp } from "lucide-react";

export function ScrollExperience() {
  const pathname = usePathname();
  const [scrollPct, setScrollPct] = React.useState(0);
  const [showTop, setShowTop] = React.useState(false);

  React.useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const pct = docHeight > 0 ? Math.min(100, Math.max(0, (y / docHeight) * 100)) : 0;
      setScrollPct(pct);
      setShowTop(y > 280);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [pathname]);

  React.useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [pathname]);

  return (
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-0 right-0 left-0 z-50 h-0.5 bg-transparent"
      >
        <div
          className="h-full bg-gradient-to-r from-primary to-secondary-accent transition-[width] duration-75 ease-out"
          style={{ width: scrollPct > 1 ? `${scrollPct}%` : "0%" }}
        />
      </div>

      {showTop && (
        <button
          type="button"
          aria-label="Scroll back to top"
          title="Back to top"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          className="fixed right-5 bottom-5 z-40 inline-flex size-9 items-center justify-center rounded-full border border-border bg-surface-2/95 text-foreground shadow-lg backdrop-blur transition-all duration-150 ease-out hover:-translate-y-0.5 hover:border-primary/60 hover:bg-elevated hover:text-primary active:scale-95"
        >
          <ArrowUp className="size-4" />
        </button>
      )}
    </>
  );
}
