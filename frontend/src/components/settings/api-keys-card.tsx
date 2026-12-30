"use client";

import * as React from "react";
import { Copy, KeyRound, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { quantEdgeApi, type ScopedApiKey } from "@/lib/api-client";

const SCOPE_OPTIONS = [
  { id: "dashboard:read", label: "dashboard:read" },
  { id: "market_data:read", label: "market_data:read" },
  { id: "portfolio:read", label: "portfolio:read" },
  { id: "backtest:run", label: "backtest:run" },
  { id: "paper:order", label: "paper:order" },
];

export function ApiKeysCard() {
  const [keys, setKeys] = React.useState<ScopedApiKey[]>([]);
  const [name, setName] = React.useState("");
  const [expiresDays, setExpiresDays] = React.useState("90");
  const [scopes, setScopes] = React.useState<string[]>([
    "dashboard:read",
    "market_data:read",
    "portfolio:read",
    "backtest:run",
  ]);
  const [busy, setBusy] = React.useState(false);
  const [mintedSecret, setMintedSecret] = React.useState<string | null>(null);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  const loadKeys = React.useCallback(async () => {
    setLoadError(null);
    try {
      const res = await quantEdgeApi.listApiKeys();
      setKeys(res.api_keys);
    } catch (err) {
      setKeys([]);
      setLoadError(err instanceof Error ? err.message : "Failed to load API keys from backend.");
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    quantEdgeApi
      .listApiKeys()
      .then((res) => {
        if (!active) return;
        setKeys(res.api_keys);
        setLoadError(null);
      })
      .catch((err) => {
        if (!active) return;
        setKeys([]);
        setLoadError(err instanceof Error ? err.message : "Failed to load API keys from backend.");
      });
    return () => {
      active = false;
    };
  }, []);

  const toggleScope = (scopeId: string) => {
    setScopes((prev) =>
      prev.includes(scopeId) ? prev.filter((s) => s !== scopeId) : [...prev, scopeId],
    );
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("Enter a descriptive name for your API key.");
      return;
    }
    if (scopes.length === 0) {
      toast.error("Select at least one least-privilege scope.");
      return;
    }
    setBusy(true);
    try {
      const res = await quantEdgeApi.createApiKey({
        name: name.trim(),
        scopes,
        expires_in_days: Number(expiresDays) || 90,
      });
      setMintedSecret(res.secret);
      setName("");
      toast.success(`API key "${res.api_key.name}" created — copy it now!`);
      await loadKeys();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create API key");
    } finally {
      setBusy(false);
    }
  };

  const handleRevoke = async (id: string) => {
    try {
      await quantEdgeApi.revokeApiKey(id);
      toast.success("API key revoked immediately");
      await loadKeys();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to revoke API key");
    }
  };

  const copySecret = () => {
    if (!mintedSecret) return;
    navigator.clipboard
      .writeText(mintedSecret)
      .then(() => toast.success("Copied API key to clipboard"))
      .catch(() => toast.error("Clipboard unavailable"));
  };

  const activeCount = keys.filter((k) => !k.revoked).length;

  return (
    <Card className="border-border bg-card">
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-sm font-semibold">
              <KeyRound className="size-4 text-primary" />
              Scoped Personal API Keys (SHA-256 Hashed)
            </CardTitle>
            <CardDescription className="text-xs">
              Generate least-privilege <code>X-API-Key</code> tokens for notebooks, CLI tools &amp; automated research scripts. Plaintext secrets are never stored.
            </CardDescription>
          </div>
          <StatusBadge label={`${activeCount} Active`} tone={activeCount > 0 ? "positive" : "neutral"} dot />
        </div>
      </CardHeader>

      <CardContent className="space-y-4 text-xs">
        <form onSubmit={handleCreate} className="space-y-3 rounded-md border border-border/70 bg-surface-2/30 p-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <div className="space-y-1 sm:col-span-6">
              <Label htmlFor="api-key-name" className="text-xs">Key Label</Label>
              <Input
                id="api-key-name"
                placeholder="e.g. Research Notebook Key"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="h-8 bg-surface text-xs"
              />
            </div>
            <div className="space-y-1 sm:col-span-3">
              <Label htmlFor="api-key-expiry" className="text-xs">Expiry</Label>
              <Select value={expiresDays} onValueChange={setExpiresDays}>
                <SelectTrigger id="api-key-expiry" className="h-8 bg-surface text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="30">30 days</SelectItem>
                  <SelectItem value="90">90 days</SelectItem>
                  <SelectItem value="180">180 days</SelectItem>
                  <SelectItem value="365">365 days</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-end sm:col-span-3">
              <Button type="submit" size="sm" className="w-full" disabled={busy}>
                <Plus className="size-3.5" />
                {busy ? "Creating..." : "Create API Key"}
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <span className="text-[11px] font-medium text-subtle">Scopes:</span>
            {SCOPE_OPTIONS.map((sc) => (
              <label
                key={sc.id}
                className="flex cursor-pointer items-center gap-1.5 font-mono text-[11px] text-foreground"
              >
                <Checkbox
                  checked={scopes.includes(sc.id)}
                  onCheckedChange={() => toggleScope(sc.id)}
                />
                {sc.label}
              </label>
            ))}
          </div>
        </form>

        {mintedSecret && (
          <div className="space-y-2 rounded-md border border-warning/50 bg-warning/10 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-warning">
                Save this API key now — it will not be shown again
              </span>
              <Button type="button" size="sm" variant="outline" className="h-7 text-[11px]" onClick={copySecret}>
                <Copy className="size-3" />
                Copy Key
              </Button>
            </div>
            <code className="block break-all rounded bg-surface px-2.5 py-1.5 font-mono text-[11px] text-foreground">
              {mintedSecret}
            </code>
            <code className="block break-all rounded bg-surface/60 px-2.5 py-1 font-mono text-[10px] text-muted-foreground">
              curl -H &quot;X-API-Key: {mintedSecret}&quot; /api/v1/paper/account
            </code>
          </div>
        )}

        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-left text-xs">
            <thead className="bg-surface-2 text-[10px] font-semibold text-subtle uppercase">
              <tr>
                <th className="px-3 py-2">Label</th>
                <th className="px-3 py-2">Prefix</th>
                <th className="px-3 py-2">Scopes</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {loadError ? (
                <tr>
                  <td colSpan={5} className="px-3 py-4 text-center text-negative">
                    Could not load API keys: {loadError}
                  </td>
                </tr>
              ) : keys.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-3 py-4 text-center text-muted-foreground">
                    No scoped API keys created in this workspace yet.
                  </td>
                </tr>
              ) : (
                keys.map((k) => (
                  <tr key={k.id} className="hover:bg-surface-2/40">
                    <td className="px-3 py-2 font-medium text-foreground">{k.name}</td>
                    <td className="px-3 py-2 font-mono text-[11px] text-primary">
                      {k.key_prefix}…
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex flex-wrap gap-1">
                        {k.scopes.map((s) => (
                          <span
                            key={s}
                            className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
                          >
                            {s}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <span
                        className={
                          k.revoked
                            ? "rounded bg-surface-2 px-1.5 py-0.5 text-[10px] font-semibold text-subtle"
                            : "rounded bg-positive/15 px-1.5 py-0.5 text-[10px] font-semibold text-positive"
                        }
                      >
                        {k.revoked ? "REVOKED" : "ACTIVE"}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right">
                      {!k.revoked && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-[11px] text-negative hover:bg-negative/10 hover:text-negative"
                          onClick={() => void handleRevoke(k.id)}
                        >
                          <Trash2 className="size-3" />
                          Revoke
                        </Button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
