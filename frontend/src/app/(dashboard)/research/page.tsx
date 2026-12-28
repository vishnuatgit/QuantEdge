"use client";

import * as React from "react";
import { BookOpenCheck, NotebookPen, Plus } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/layout/page-header";
import { useQuantEdge } from "@/components/providers/quantedge-store";
import { FilterBar } from "@/components/shared/filter-bar";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatDate } from "@/lib/format";

export default function ResearchWorkspacePage() {
  const { notebooks, addNotebook, settings } = useQuantEdge();
  const [search, setSearch] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const [title, setTitle] = React.useState("");
  const [summary, setSummary] = React.useState("");
  const [tags, setTags] = React.useState("factor, equities");
  const [finding, setFinding] = React.useState("");

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return notebooks.filter(
      (n) =>
        !q ||
        n.title.toLowerCase().includes(q) ||
        n.summary.toLowerCase().includes(q) ||
        n.tags.some((t) => t.toLowerCase().includes(q)),
    );
  }, [notebooks, search]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    addNotebook({
      title: title.trim(),
      summary: summary.trim() || "Exploratory quantitative hypothesis note.",
      author: settings.displayName,
      tags: tags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
      status: "in-progress",
      findings: finding.trim() ? [finding.trim()] : ["Initial hypothesis logged for review."],
      cells: 8,
    });
    toast.success("Created research note in local workspace");
    setTitle("");
    setSummary("");
    setFinding("");
    setOpen(false);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Research Workspace"
        description="Factor studies, regime diagnostics and structured quantitative research notes."
        badge={<StatusBadge label="Research Notes · Demo" tone="info" />}
        actions={
          <Button size="sm" onClick={() => setOpen(true)}>
            <Plus className="size-3.5" />
            New Research Note
          </Button>
        }
      />

      <FilterBar
        search={search}
        onSearchChange={setSearch}
        placeholder="Search research notes, factors, tags..."
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {filtered.map((nb) => (
          <Card key={nb.id} className="border-border bg-card">
            <CardHeader className="pb-2">
              <div className="flex items-start justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                  <NotebookPen className="size-4 shrink-0 text-primary" />
                  {nb.title}
                </CardTitle>
                <StatusBadge
                  label={nb.status}
                  tone={
                    nb.status === "published"
                      ? "positive"
                      : nb.status === "review"
                        ? "warning"
                        : "info"
                  }
                />
              </div>
              <CardDescription className="text-xs">{nb.summary}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="space-y-1.5 rounded-md border border-border/60 bg-surface-2/40 p-2.5">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-foreground">
                  <BookOpenCheck className="size-3.5 text-primary" />
                  Key Findings (Demo)
                </div>
                <ul className="list-disc space-y-1 pl-4 text-[11px] text-muted-foreground">
                  {nb.findings.map((f, idx) => (
                    <li key={idx}>{f}</li>
                  ))}
                </ul>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {nb.tags.map((t) => (
                    <span
                      key={t}
                      className="rounded bg-surface-2 px-2 py-0.5 font-mono text-[10px] text-muted-foreground"
                    >
                      #{t}
                    </span>
                  ))}
                </div>
                <span className="text-[11px] text-subtle">
                  {nb.author} · {nb.cells} cells · Updated {formatDate(nb.updatedAt)}
                </span>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="border-border bg-surface sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">New Research Note</DialogTitle>
            <DialogDescription className="text-xs">
              Log a quantitative research hypothesis in local state.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-3">
            <div className="space-y-1.5">
              <Label className="text-xs">Title</Label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Earnings Drift in NIFTY Midcap 150"
                className="h-8 bg-surface-2 text-xs"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Summary</Label>
              <Textarea
                rows={2}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Brief study scope and methodology..."
                className="bg-surface-2 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Initial Finding</Label>
              <Input
                value={finding}
                onChange={(e) => setFinding(e.target.value)}
                placeholder="Key observation from preliminary tests..."
                className="h-8 bg-surface-2 text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Tags (comma separated)</Label>
              <Input
                value={tags}
                onChange={(e) => setTags(e.target.value)}
                className="h-8 bg-surface-2 text-xs"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm">
                Save Note
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
