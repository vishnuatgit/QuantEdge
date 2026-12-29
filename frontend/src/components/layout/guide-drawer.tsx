"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, BookOpen, Compass, Lightbulb, Sparkles } from "lucide-react";

import { useQuantEdge } from "@/components/providers/quantedge-store";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { getScreenGuide, PLATFORM_PLAYBOOKS } from "@/constants/screen-guides";

const MODE_LABELS: Record<"visual" | "hybrid" | "developer", string> = {
  visual: "Beginner Mode",
  hybrid: "Intermediate Mode",
  developer: "Advanced Algo Mode",
};

export function GuideDrawer() {
  const pathname = usePathname();
  const { guideOpen, setGuideOpen, experienceMode, setExperienceMode } = useQuantEdge();
  const guide = getScreenGuide(pathname);

  return (
    <Sheet open={guideOpen} onOpenChange={setGuideOpen}>
      <SheetContent
        side="right"
        className="w-full gap-0 border-l border-border bg-sidebar p-0 sm:max-w-md"
      >
        <SheetHeader className="border-b border-border px-5 py-4 pr-12">
          <div className="flex items-center gap-2">
            <Compass className="size-4 text-primary" />
            <SheetTitle className="text-base font-semibold text-foreground">
              How to Use QuantEdge
            </SheetTitle>
          </div>
          <SheetDescription className="text-xs text-muted-foreground">
            Context-aware guide for <strong className="text-foreground">{guide.title}</strong>
          </SheetDescription>
        </SheetHeader>

        <Tabs defaultValue="page" className="flex min-h-0 flex-1 flex-col">
          <div className="border-b border-border/70 px-5 py-2.5">
            <TabsList className="grid w-full grid-cols-2 bg-surface-2">
              <TabsTrigger value="page" className="text-xs">
                This Screen
              </TabsTrigger>
              <TabsTrigger value="playbook" className="text-xs">
                Platform Playbook
              </TabsTrigger>
            </TabsList>
          </div>

          <ScrollArea className="min-h-0 flex-1">
            <TabsContent value="page" className="m-0 space-y-5 p-5 text-xs">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <StatusBadge label={guide.category} tone="brand" />
                  <StatusBadge label={MODE_LABELS[experienceMode]} tone="info" />
                </div>
                <p className="pt-1 text-sm font-semibold text-foreground">{guide.tagline}</p>
                <p className="leading-relaxed text-muted-foreground">
                  <strong className="text-foreground/90">Best for:</strong> {guide.bestFor}
                </p>
              </div>

              <div className="space-y-2.5">
                <div className="eyebrow">Step-by-Step Guide</div>
                <ol className="space-y-2">
                  {guide.steps.map((step, i) => (
                    <li
                      key={i}
                      className="flex gap-2.5 rounded-md border border-border/60 bg-surface/60 px-3 py-2 leading-relaxed text-foreground/90"
                    >
                      <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/15 font-mono text-[10px] font-semibold text-primary">
                        {i + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="space-y-2 rounded-md border border-primary/30 bg-primary/8 p-3.5">
                <div className="flex items-center gap-1.5 font-semibold text-primary">
                  <Sparkles className="size-3.5" />
                  Tip for {MODE_LABELS[experienceMode]}
                </div>
                <p className="leading-relaxed text-foreground/90">
                  {guide.modeTips[experienceMode]}
                </p>
              </div>

              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-subtle uppercase">
                  <Lightbulb className="size-3.5 text-warning" />
                  Make the Best Use of This Screen
                </div>
                <ul className="space-y-1.5 pl-4 text-muted-foreground list-disc">
                  {guide.proTips.map((tip, i) => (
                    <li key={i} className="leading-relaxed">
                      {tip}
                    </li>
                  ))}
                </ul>
              </div>

              {guide.nextSteps.length > 0 && (
                <div className="space-y-2 pt-1">
                  <div className="eyebrow">Recommended Next Steps</div>
                  <div className="flex flex-wrap gap-2">
                    {guide.nextSteps.map((ns) => (
                      <Button
                        key={ns.href}
                        variant="outline"
                        size="sm"
                        asChild
                        onClick={() => setGuideOpen(false)}
                      >
                        <Link href={ns.href}>
                          {ns.label}
                          <ArrowRight className="size-3.5" />
                        </Link>
                      </Button>
                    ))}
                  </div>
                </div>
              )}

              <div className="rounded-md border border-border/70 bg-surface-2/40 p-3 text-[11px] text-subtle">
                <strong className="text-foreground">Shortcuts:</strong> Press{" "}
                <kbd className="rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px]">
                  Ctrl/⌘+K
                </kbd>{" "}
                for quick search ·{" "}
                <kbd className="rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px]">
                  Ctrl/⌘+B
                </kbd>{" "}
                to collapse sidebar.
              </div>
            </TabsContent>

            <TabsContent value="playbook" className="m-0 space-y-4 p-5 text-xs">
              <p className="leading-relaxed text-muted-foreground">
                Follow the track matching your experience level to get maximum value out of
                QuantEdge — from zero coding to quantitative research.
              </p>

              {PLATFORM_PLAYBOOKS.map((pb) => (
                <div
                  key={pb.id}
                  className="space-y-2.5 rounded-lg border border-border bg-surface/60 p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold text-foreground">{pb.title}</div>
                      <div className="text-[11px] text-subtle">{pb.subtitle}</div>
                    </div>
                    <Button
                      variant={experienceMode === pb.id ? "default" : "outline"}
                      size="xs"
                      onClick={() => setExperienceMode(pb.id)}
                    >
                      {experienceMode === pb.id ? "Active" : "Switch"}
                    </Button>
                  </div>

                  <div className="space-y-1.5 pt-1">
                    {pb.steps.map((s, idx) => (
                      <Link
                        key={s.title}
                        href={s.href}
                        onClick={() => setGuideOpen(false)}
                        className="flex items-start gap-2 rounded px-2 py-1.5 transition-colors hover:bg-surface-2"
                      >
                        <span className="mt-0.5 font-mono text-[10px] font-semibold text-primary">
                          0{idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="font-medium text-foreground">{s.title}</div>
                          <div className="text-[11px] text-muted-foreground">{s.detail}</div>
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              ))}
            </TabsContent>
          </ScrollArea>
        </Tabs>

        <div className="border-t border-border bg-surface/60 px-5 py-3">
          <Button className="w-full" size="sm" asChild onClick={() => setGuideOpen(false)}>
            <Link href="/guide">
              <BookOpen className="size-3.5" />
              Open Full Playbook &amp; All-Screens Guide
            </Link>
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
