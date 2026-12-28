"use client";

import * as React from "react";
import { CheckCircle2, Code2, GitCommit, ShieldAlert, XCircle } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/layout/page-header";
import { useQuantEdge } from "@/components/providers/quantedge-store";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { API_BASE_URL } from "@/lib/api-client";

const STARTER_PYTHON = `import pandas as pd

def generate_signals(df: pd.DataFrame, params: dict) -> pd.Series:
    """
    QuantEdge Python Strategy SDK (Causal — zero look-ahead).
    Return +1 (BUY), -1 (SELL), or 0 (HOLD) aligned to df.index.
    """
    fast = int(params.get("fast_period", 9))
    slow = int(params.get("slow_period", 21))
    ema_fast = df["close"].ewm(span=fast, adjust=False).mean()
    ema_slow = df["close"].ewm(span=slow, adjust=False).mean()

    sig = pd.Series(0, index=df.index, dtype=int)
    buy = (ema_fast > ema_slow) & (ema_fast.shift(1) <= ema_slow.shift(1))
    sell = (ema_fast < ema_slow) & (ema_fast.shift(1) >= ema_slow.shift(1))
    return sig.mask(buy, 1).mask(sell, -1)
`;

export default function PythonWorkspacePage() {
  const { activeUserId, activeWorkspace } = useQuantEdge();
  const [code, setCode] = React.useState(STARTER_PYTHON);
  const [commitMsg, setCommitMsg] = React.useState("v1: 9/21 EMA SDK strategy");
  const [validation, setValidation] = React.useState<{
    valid: boolean;
    errors: string[];
    warnings: string[];
    execution_policy: string;
  } | null>(null);

  const validateCode = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/developer/validate-python`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-User-Id": activeUserId,
          "X-Workspace-Id": activeWorkspace.id,
        },
        body: JSON.stringify({ source_code: code }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.detail ?? "Permission denied or validation error");
        return;
      }
      setValidation(data);
      toast[data.valid ? "success" : "error"](
        data.valid ? "AST Security & SDK Validation Passed" : "Security or Syntax Issues Detected",
      );
    } catch {
      toast.error("Backend unreachable");
    }
  };

  const saveVersion = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/strategies/stg-ema-crossover/versions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-User-Id": activeUserId,
          "X-Workspace-Id": activeWorkspace.id,
        },
        body: JSON.stringify({ commit_message: commitMsg, python_code: code }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.detail ?? "Failed to save version");
        return;
      }
      toast.success(`Saved Strategy Version v${data.version_number}`);
    } catch {
      toast.error("Backend unreachable");
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Python Strategy Workspace"
        description="Developer Mode SDK editor with AST static security analysis and immutable strategy version control."
        badge={<StatusBadge label="Sandboxed AST Policy" tone="info" dot />}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => void validateCode()}>
              <Code2 className="size-3.5" />
              Validate AST &amp; SDK
            </Button>
            <Button size="sm" onClick={() => void saveVersion()}>
              <GitCommit className="size-3.5" />
              Save Version
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Card className="border-border bg-card xl:col-span-8">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">strategy.py (QuantEdge SDK)</CardTitle>
            <CardDescription className="text-xs">
              Arbitrary code is never executed inside the main API process — validated via AST and
              designed for isolated sandboxed worker containers.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Textarea
              rows={16}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="font-mono text-xs bg-background"
            />
            <div className="flex items-center gap-2">
              <Input
                value={commitMsg}
                onChange={(e) => setCommitMsg(e.target.value)}
                placeholder="Version commit message..."
                className="h-8 bg-surface-2 text-xs"
              />
            </div>
          </CardContent>
        </Card>

        <Card className="border-border bg-card xl:col-span-4">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Security &amp; Sandbox Diagnostics</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            {validation ? (
              <>
                <div className="flex items-center gap-2 font-semibold">
                  {validation.valid ? (
                    <CheckCircle2 className="size-4 text-positive" />
                  ) : (
                    <XCircle className="size-4 text-negative" />
                  )}
                  <span>{validation.valid ? "Sandbox Ready (AST Passed)" : "Blocked by Security Policy"}</span>
                </div>
                {validation.errors.map((e, i) => (
                  <div key={i} className="rounded border border-negative/40 bg-negative/10 p-2 text-negative">
                    {e}
                  </div>
                ))}
                <p className="text-[11px] text-subtle">{validation.execution_policy}</p>
              </>
            ) : (
              <div className="flex items-start gap-2 rounded border border-border bg-surface-2/40 p-3 text-muted-foreground">
                <ShieldAlert className="mt-0.5 size-4 shrink-0 text-primary" />
                <p>
                  Click <strong>Validate AST &amp; SDK</strong> to inspect imports (`os`, `sys`,
                  `subprocess`, `socket`, `eval`, `exec` are blocked) and verify your{" "}
                  <code>generate_signals(df, params)</code> entry point.
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
