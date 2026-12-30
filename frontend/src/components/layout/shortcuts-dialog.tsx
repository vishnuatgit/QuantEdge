"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Keyboard } from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const SHORTCUT_GROUPS = [
  {
    title: "Power Actions",
    items: [
      { keys: ["⌘ / Ctrl", "K"], desc: "Open global search & navigation" },
      { keys: ["Shift", "T"], desc: "Open Quick Paper Trade drawer" },
      { keys: ["?"], desc: "Show keyboard shortcuts cheatsheet" },
      { keys: ["Esc"], desc: "Close open dialog or drawer" },
    ],
  },
  {
    title: "Go-To Chord Navigation (Press G then key)",
    items: [
      { keys: ["G", "C"], desc: "Command Center" },
      { keys: ["G", "M"], desc: "Markets & NSE Pulse" },
      { keys: ["G", "B"], desc: "Backtesting & Strategy Arena" },
      { keys: ["G", "P"], desc: "Portfolio & Stress Tester" },
      { keys: ["G", "E"], desc: "Execution Center (TWAP/VWAP)" },
      { keys: ["G", "O"], desc: "Options Chain & Greeks" },
      { keys: ["G", "R"], desc: "Risk Management" },
      { keys: ["G", "S"], desc: "Settings, 2FA & API Keys" },
    ],
  },
];

const CHORD_ROUTES: Record<string, string> = {
  c: "/command-center",
  m: "/markets",
  b: "/backtesting",
  p: "/portfolio",
  e: "/execution",
  o: "/options",
  r: "/risk",
  s: "/settings",
};

interface ShortcutsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenQuickTrade: () => void;
}

export function ShortcutsDialog({
  open,
  onOpenChange,
  onOpenQuickTrade,
}: ShortcutsDialogProps) {
  const router = useRouter();
  const gPressedAtRef = React.useRef<number>(0);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (
        tag === "input" ||
        tag === "textarea" ||
        tag === "select" ||
        target?.isContentEditable
      ) {
        return;
      }

      if (e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey && e.key.toUpperCase() === "T") {
        e.preventDefault();
        onOpenQuickTrade();
        return;
      }

      if (!e.metaKey && !e.ctrlKey && !e.altKey && e.key === "?") {
        e.preventDefault();
        onOpenChange(true);
        return;
      }

      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const lower = e.key.toLowerCase();
      if (lower === "g") {
        gPressedAtRef.current = Date.now();
        return;
      }
      if (Date.now() - gPressedAtRef.current < 1200 && CHORD_ROUTES[lower]) {
        e.preventDefault();
        gPressedAtRef.current = 0;
        router.push(CHORD_ROUTES[lower]);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onOpenChange, onOpenQuickTrade, router]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg border-border bg-card">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-semibold">
            <Keyboard className="size-4 text-primary" />
            Keyboard Shortcuts
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Navigate QuantEdge like an institutional trading terminal.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pt-1 text-xs">
          {SHORTCUT_GROUPS.map((group) => (
            <div key={group.title} className="space-y-2">
              <div className="text-[10px] font-semibold tracking-wider text-subtle uppercase">
                {group.title}
              </div>
              <div className="divide-y divide-border/50 rounded-md border border-border/70 bg-surface/50">
                {group.items.map((item) => (
                  <div
                    key={item.desc}
                    className="flex items-center justify-between px-3 py-2"
                  >
                    <span className="text-muted-foreground">{item.desc}</span>
                    <div className="flex items-center gap-1">
                      {item.keys.map((k, i) => (
                        <React.Fragment key={k}>
                          {i > 0 && <span className="text-[10px] text-subtle">+</span>}
                          <kbd className="rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px] text-foreground">
                            {k}
                          </kbd>
                        </React.Fragment>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
