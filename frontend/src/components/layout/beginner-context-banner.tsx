"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { Compass, Lightbulb, X } from "lucide-react";

import { useQuantEdge } from "@/components/providers/quantedge-store";
import { Button } from "@/components/ui/button";
import { getScreenGuide } from "@/constants/screen-guides";

const STORAGE_KEY = "qe_hide_beginner_banner";

export function BeginnerContextBanner() {
  const pathname = usePathname();
  const { experienceMode, setGuideOpen } = useQuantEdge();
  const [hidden, setHidden] = React.useState(false);

  React.useEffect(() => {
    let timer: number | undefined;
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY) === "1";
      if (saved) {
        timer = window.setTimeout(() => setHidden(true), 0);
      }
    } catch {
      // ignore storage errors
    }
    return () => {
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, []);

  if (experienceMode !== "visual" || pathname === "/guide" || hidden) {
    return null;
  }

  const guide = getScreenGuide(pathname);
  const firstStep = guide.steps[0];

  const handleHide = () => {
    setHidden(true);
    try {
      window.localStorage.setItem(STORAGE_KEY, "1");
    } catch {
      // ignore
    }
  };

  return (
    <div
      role="region"
      aria-label={`Beginner guide for ${guide.title}`}
      className="mb-5 flex flex-col gap-3 rounded-lg border border-primary/30 bg-primary/6 px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-2.5">
        <Lightbulb className="mt-0.5 size-4 shrink-0 text-primary" />
        <div className="space-y-0.5">
          <div className="font-semibold text-foreground">
            What is <span className="text-primary">{guide.title}</span>?{" "}
            <span className="font-normal text-muted-foreground">{guide.tagline}</span>
          </div>
          <p className="text-[11px] text-muted-foreground">
            <strong className="text-foreground/90">Best for:</strong> {guide.bestFor}
            {firstStep && (
              <>
                {" "}
                · <strong className="text-foreground/90">First step:</strong> {firstStep}
              </>
            )}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5 self-start sm:self-center">
        <Button
          type="button"
          variant="outline"
          size="xs"
          onClick={() => setGuideOpen(true)}
          className="border-primary/40 bg-background/60 text-foreground hover:bg-primary/15"
        >
          <Compass className="size-3.5 text-primary" />
          Step-by-Step &amp; Glossary
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={handleHide}
          aria-label="Hide beginner page tips"
          title="Hide beginner tips (always available via ? icon)"
          className="size-7 text-subtle hover:text-foreground"
        >
          <X className="size-3.5" />
        </Button>
      </div>
    </div>
  );
}
