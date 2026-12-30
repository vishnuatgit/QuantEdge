"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, CandlestickChart, Compass, FlaskConical } from "lucide-react";

import { useQuantEdge } from "@/components/providers/quantedge-store";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { ALL_NAV_ITEMS } from "@/constants/navigation";
import { INSTRUMENTS } from "@/data/market";
import { formatPercent, formatPrice } from "@/lib/format";

export function SearchDialog() {
  const router = useRouter();
  const { searchOpen, setSearchOpen, strategies } = useQuantEdge();

  const navigate = (href: string) => {
    setSearchOpen(false);
    router.push(href);
  };

  return (
    <CommandDialog
      open={searchOpen}
      onOpenChange={setSearchOpen}
      title="Global Search"
      description="Search pages, instruments and strategies across QuantEdge"
    >
      <Command className="border border-border bg-popover">
        <CommandInput placeholder="Search instruments, strategies, or jump to module..." />
        <CommandList className="max-h-[420px]">
          <CommandEmpty>No matching modules, instruments or strategies found.</CommandEmpty>

          <CommandGroup heading="Navigation Modules">
            {ALL_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <CommandItem
                  key={item.href}
                  value={`${item.title} ${item.group} ${item.description}`}
                  onSelect={() => navigate(item.href)}
                  className="flex cursor-pointer items-center justify-between gap-3 py-2 transition-colors"
                >
                  <div className="flex items-center gap-2.5">
                    <Icon className="size-4 text-primary" />
                    <div>
                      <div className="text-xs font-medium text-foreground">{item.title}</div>
                      <div className="text-[11px] text-subtle">{item.description}</div>
                    </div>
                  </div>
                  <span className="text-[10px] font-medium tracking-wider text-subtle uppercase">
                    {item.group}
                  </span>
                </CommandItem>
              );
            })}
          </CommandGroup>

          <CommandSeparator />

          <CommandGroup heading="Instruments (NSE & BSE)">
            {INSTRUMENTS.slice(0, 14).map((inst) => (
              <CommandItem
                key={inst.symbol}
                value={`${inst.symbol} ${inst.displaySymbol} ${inst.name} ${inst.exchange}`}
                onSelect={() => navigate(`/markets?symbol=${encodeURIComponent(inst.symbol)}`)}
                className="flex cursor-pointer items-center justify-between gap-3 py-2 transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  <CandlestickChart className="size-4 text-info" />
                  <div>
                    <div className="flex items-center gap-2 text-xs font-medium text-foreground">
                      <span>{inst.displaySymbol}</span>
                      <span className="text-[10px] text-subtle">{inst.exchange}</span>
                    </div>
                    <div className="text-[11px] text-subtle">{inst.name}</div>
                  </div>
                </div>
                <div className="text-right num">
                  <div className="text-xs font-medium text-foreground">
                    {formatPrice(inst.price, inst.currency, inst.decimals)}
                  </div>
                  <div
                    className={
                      inst.changePct >= 0
                        ? "text-[11px] text-positive"
                        : "text-[11px] text-negative"
                    }
                  >
                    {formatPercent(inst.changePct)}
                  </div>
                </div>
              </CommandItem>
            ))}
          </CommandGroup>

          <CommandSeparator />

          <CommandGroup heading="Strategies">
            {strategies.map((s) => (
              <CommandItem
                key={s.id}
                value={`${s.name} ${s.category} ${s.universe} ${s.tags.join(" ")}`}
                onSelect={() => navigate(`/backtesting?strategy=${encodeURIComponent(s.id)}`)}
                className="flex cursor-pointer items-center justify-between gap-3 py-2 transition-colors"
              >
                <div className="flex items-center gap-2.5">
                  <FlaskConical className="size-4 text-primary" />
                  <div>
                    <div className="text-xs font-medium text-foreground">{s.name}</div>
                    <div className="text-[11px] text-subtle">
                      {s.category} · {s.universe} ({s.timeframe})
                    </div>
                  </div>
                </div>
                <span className="flex items-center gap-1 text-xs font-medium text-positive num">
                  {formatPercent(s.simulatedReturn)}
                  <ArrowUpRight className="size-3" />
                </span>
              </CommandItem>
            ))}
          </CommandGroup>
        </CommandList>
        <div className="flex items-center justify-between border-t border-border px-3 py-2 text-[11px] text-subtle">
          <span className="flex items-center gap-1.5">
            <Compass className="size-3" />
            QuantEdge Command Palette
          </span>
          <span>ESC to close</span>
        </div>
      </Command>
    </CommandDialog>
  );
}
