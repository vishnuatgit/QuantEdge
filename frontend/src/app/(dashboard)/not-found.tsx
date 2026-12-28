import Link from "next/link";
import { Compass, Home } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function DashboardNotFound() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center p-6">
      <div className="w-full max-w-md rounded-lg border border-border bg-card p-6 text-center">
        <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-surface-2 text-primary">
          <Compass className="size-5" />
        </div>
        <h2 className="mt-4 text-base font-semibold text-foreground">Module Not Found</h2>
        <p className="mt-1.5 text-xs text-muted-foreground">
          The page you requested does not exist in QuantEdge. Return to Command Center or press{" "}
          <kbd className="rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px]">
            Ctrl+K
          </kbd>{" "}
          to jump anywhere.
        </p>
        <Button size="sm" asChild className="mt-5">
          <Link href="/command-center">
            <Home className="size-3.5" />
            Back to Command Center
          </Link>
        </Button>
      </div>
    </div>
  );
}
