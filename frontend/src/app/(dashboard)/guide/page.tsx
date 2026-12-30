"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, Compass, HelpCircle, Lightbulb, Sparkles } from "lucide-react";

import { PageHeader } from "@/components/layout/page-header";
import { useQuantEdge } from "@/components/providers/quantedge-store";
import { FilterBar } from "@/components/shared/filter-bar";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  GLOSSARY_CATEGORIES,
  GLOSSARY_TERMS,
  type GlossaryCategory,
} from "@/constants/glossary";
import {
  ALL_SCREEN_GUIDES,
  PLATFORM_PLAYBOOKS,
  type GuideCategory,
} from "@/constants/screen-guides";

const CATEGORIES: ("All" | GuideCategory)[] = [
  "All",
  "Workspace",
  "Strategies",
  "Portfolio",
  "Research & Quant",
  "System",
];

export default function GuidePage() {
  const { experienceMode, setExperienceMode, setGuideOpen } = useQuantEdge();
  const [category, setCategory] = React.useState<"All" | GuideCategory>("All");
  const [search, setSearch] = React.useState("");
  const [termCat, setTermCat] = React.useState<"All" | GlossaryCategory>("All");
  const [termSearch, setTermSearch] = React.useState("");

  const filteredTerms = React.useMemo(() => {
    const q = termSearch.trim().toLowerCase();
    return GLOSSARY_TERMS.filter((t) => {
      if (termCat !== "All" && t.category !== termCat) return false;
      if (!q) return true;
      return (
        t.term.toLowerCase().includes(q) ||
        t.shortMeaning.toLowerCase().includes(q) ||
        t.example.toLowerCase().includes(q)
      );
    });
  }, [termCat, termSearch]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return ALL_SCREEN_GUIDES.filter((g) => {
      if (category !== "All" && g.category !== category) return false;
      if (!q) return true;
      return (
        g.title.toLowerCase().includes(q) ||
        g.tagline.toLowerCase().includes(q) ||
        g.bestFor.toLowerCase().includes(q) ||
        g.steps.some((s) => s.toLowerCase().includes(q)) ||
        g.proTips.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [category, search]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="How to Use QuantEdge"
        description="Complete platform playbook and step-by-step guide for every single screen — from absolute beginner to quant developer."
        badge={<StatusBadge label={`${ALL_SCREEN_GUIDES.length} Screen Guides`} tone="brand" dot />}
        actions={
          <Button size="sm" onClick={() => setGuideOpen(true)}>
            <Compass className="size-3.5" />
            Open Side Guide Drawer
          </Button>
        }
      />

      {/* 3 Persona Playbook Tracks */}
      <div className="space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-foreground">
            How to Make the Best Use of QuantEdge — Pick Your Track
          </h2>
          <p className="text-xs text-muted-foreground">
            Every track uses the same ₹10,00,000 paper trading ledger, backtesting engine, and NSE/BSE data layer.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {PLATFORM_PLAYBOOKS.map((pb) => {
            const isActive = experienceMode === pb.id;
            return (
              <Card
                key={pb.id}
                className={isActive ? "border-primary/50 bg-card" : "border-border bg-card"}
              >
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between gap-2">
                    <CardTitle className="text-sm font-semibold text-foreground">
                      {pb.title}
                    </CardTitle>
                    <Button
                      size="xs"
                      variant={isActive ? "default" : "outline"}
                      onClick={() => setExperienceMode(pb.id)}
                    >
                      {isActive ? "Active Mode" : "Switch Mode"}
                    </Button>
                  </div>
                  <CardDescription className="text-xs">{pb.goal}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-1.5 text-xs">
                  {pb.steps.map((s, idx) => (
                    <Link
                      key={s.title}
                      href={s.href}
                      className="flex items-start gap-2 rounded-md border border-border/50 bg-surface-2/40 px-2.5 py-2 transition-colors hover:border-primary/40 hover:bg-surface-2"
                    >
                      <span className="mt-0.5 font-mono text-[10px] font-semibold text-primary">
                        0{idx + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1 font-medium text-foreground">
                          <span>{s.title}</span>
                          <ArrowUpRight className="size-3 shrink-0 text-subtle" />
                        </div>
                        <p className="text-[11px] text-muted-foreground">{s.detail}</p>
                      </div>
                    </Link>
                  ))}
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>

      {/* Quant & Indian Markets 101 — Zero Knowledge Gaps */}
      <div className="space-y-3">
        <div>
          <h2 className="text-sm font-semibold text-foreground">
            Quant &amp; Indian Markets 101 — Zero Knowledge Gaps
          </h2>
          <p className="text-xs text-muted-foreground">
            The 4 core concepts every trader should understand before testing or placing a paper order.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          {[
            {
              num: "01",
              title: "NSE/BSE & ₹10L Paper Trading",
              body: "You trade with virtual ₹10,00,000 during IST hours (09:15–15:30). Real Indian statutory fees (brokerage, STT, exchange txn, GST, stamp duty) are deducted so practice matches reality — with zero real-money risk.",
              cta: "Open Execution Center",
              href: "/execution",
            },
            {
              num: "02",
              title: "BUY / HOLD / SELL Signals",
              body: "Scores combine EMA trend, MACD momentum, and RSI stretch. Each card shows LTP (last price), Stop-Loss (loss cap), Target (profit goal), Risk:Reward (R:R), and bullet reasons why — for research, not SEBI advice.",
              cta: "See Live Signals",
              href: "/portfolio#trade-signals",
            },
            {
              num: "03",
              title: "Trusting a Backtest Safely",
              body: "Don't chase highest return alone. Check Out-of-Sample (OOS) results, Max Drawdown (worst dip), Sharpe (>1.0 is solid), and Monte Carlo luck tests before deploying any rule.",
              cta: "Open Backtesting Studio",
              href: "/backtesting",
            },
            {
              num: "04",
              title: "Strategy Lifecycle (Draft → Live-Paper)",
              body: "Strategies never auto-trade until you explicitly approve and deploy them. Go to Strategy Library → Approve → Deploy (paper_trading), then click Evaluate Deployed Strategies in Execution Center.",
              cta: "Open Strategy Library",
              href: "/strategies",
            },
          ].map((item) => (
            <Card key={item.num} className="flex flex-col justify-between border-border bg-card">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-semibold text-primary">
                    LESSON {item.num}
                  </span>
                </div>
                <CardTitle className="text-sm font-semibold text-foreground">
                  {item.title}
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-1 flex-col justify-between gap-3 text-xs">
                <p className="leading-relaxed text-muted-foreground">{item.body}</p>
                <Link
                  href={item.href}
                  className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                >
                  {item.cta}
                  <ArrowUpRight className="size-3.5" />
                </Link>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>

      {/* Full Searchable 24-Term Glossary */}
      <div className="space-y-4">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <HelpCircle className="size-4 text-primary" />
            What is What? Plain-English Glossary ({GLOSSARY_TERMS.length} Terms)
          </h2>
          <p className="text-xs text-muted-foreground">
            Search any metric, indicator, order type, or data badge used anywhere in QuantEdge.
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="overflow-x-auto pb-1">
            <div
              role="group"
              aria-label="Filter glossary terms by category"
              className="inline-flex h-9 items-center gap-1 rounded-lg bg-surface-2 p-1"
            >
              {(["All", ...GLOSSARY_CATEGORIES] as const).map((c) => {
                const active = termCat === c;
                return (
                  <button
                    key={c}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setTermCat(c)}
                    className={`inline-flex h-7 shrink-0 items-center rounded-md px-2.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      active
                        ? "bg-surface text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {c}
                  </button>
                );
              })}
            </div>
          </div>

          <FilterBar
            search={termSearch}
            onSearchChange={setTermSearch}
            placeholder="Search RSI, Sharpe, Beta, Limit Order..."
          />
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filteredTerms.length === 0 ? (
            <div className="col-span-full rounded-lg border border-dashed border-border bg-surface-2/30 px-4 py-8 text-center text-xs text-muted-foreground">
              No glossary terms match {termSearch.trim() ? <>&ldquo;{termSearch.trim()}&rdquo;</> : "the selected category"}.
            </div>
          ) : filteredTerms.map((item) => (
            <Card key={item.term} className="border-border bg-card">
              <CardHeader className="pb-1.5">
                <div className="flex items-start justify-between gap-2">
                  <CardTitle className="text-xs font-semibold text-foreground">
                    {item.term}
                  </CardTitle>
                  <span className="shrink-0 rounded bg-surface-2 px-1.5 py-0.5 text-[9px] font-medium text-subtle">
                    {item.category}
                  </span>
                </div>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                <p className="leading-relaxed text-foreground/90">{item.shortMeaning}</p>
                <p className="rounded bg-surface-2/60 px-2.5 py-1.5 text-[11px] leading-snug text-muted-foreground">
                  <strong className="text-primary">Example:</strong> {item.example}
                </p>
                <Link
                  href={item.whereToSee.href}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
                >
                  Open {item.whereToSee.label}
                  <ArrowUpRight className="size-3" />
                </Link>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>

      {/* Every-Screen Searchable Guide */}
      <div className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="overflow-x-auto pb-1">
            <div
              role="group"
              aria-label="Filter screen guides by category"
              className="inline-flex h-9 items-center gap-1 rounded-lg bg-surface-2 p-1"
            >
              {CATEGORIES.map((c) => {
                const active = category === c;
                return (
                  <button
                    key={c}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setCategory(c)}
                    className={`inline-flex h-7 shrink-0 items-center rounded-md px-2.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      active
                        ? "bg-surface text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {c}
                  </button>
                );
              })}
            </div>
          </div>

          <FilterBar
            search={search}
            onSearchChange={setSearch}
            placeholder="Search any screen, workflow or tip..."
          />
        </div>

        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {filtered.length === 0 ? (
            <div className="col-span-full rounded-lg border border-dashed border-border bg-surface-2/30 px-4 py-8 text-center text-xs text-muted-foreground">
              No screen guides match {search.trim() ? <>&ldquo;{search.trim()}&rdquo;</> : "the selected category"}.
            </div>
          ) : filtered.map((g) => (
            <Card key={g.href} className="flex flex-col justify-between border-border bg-card">
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <CardTitle className="text-sm font-semibold">{g.title}</CardTitle>
                      <StatusBadge label={g.category} tone="neutral" />
                    </div>
                    <CardDescription className="mt-1 text-xs">{g.tagline}</CardDescription>
                  </div>
                  <Button variant="outline" size="xs" asChild>
                    <Link href={g.href}>
                      Open
                      <ArrowUpRight className="size-3" />
                    </Link>
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <ol className="space-y-1.5">
                  {g.steps.map((step, idx) => (
                    <li key={idx} className="flex gap-2 text-muted-foreground">
                      <span className="font-mono text-[10px] font-semibold text-primary mt-0.5">
                        {idx + 1}.
                      </span>
                      <span className="leading-relaxed">{step}</span>
                    </li>
                  ))}
                </ol>

                <div className="rounded-md border border-primary/25 bg-primary/8 px-3 py-2 text-[11px]">
                  <span className="inline-flex items-center gap-1 font-semibold text-primary">
                    <Sparkles className="size-3" />
                    Current mode tip:
                  </span>{" "}
                  <span className="text-foreground/90">{g.modeTips[experienceMode]}</span>
                </div>

                {g.proTips.length > 0 && (
                  <div className="space-y-1.5 rounded-md border border-border/60 bg-surface-2/40 px-3 py-2 text-[11px] text-muted-foreground">
                    {g.proTips.map((tip, tipIdx) => (
                      <div key={tipIdx} className="flex items-start gap-2">
                        <Lightbulb className="mt-0.5 size-3.5 shrink-0 text-warning" />
                        <span>{tip}</span>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
