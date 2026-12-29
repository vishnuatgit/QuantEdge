"use client";

import * as React from "react";
import { Plus, RefreshCw, ShieldCheck, UserPlus } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/layout/page-header";
import { useQuantEdge } from "@/components/providers/quantedge-store";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { API_BASE_URL } from "@/lib/api-client";
import { formatDateTime } from "@/lib/format";

export default function AdminRolesPage() {
  const { activeUserId, activeWorkspace } = useQuantEdge();
  const [users, setUsers] = React.useState<Record<string, unknown>[]>([]);
  const [roles, setRoles] = React.useState<{ id: string; name: string; description: string; permissions: string[] }[]>([]);
  const [workspaces, setWorkspaces] = React.useState<Record<string, unknown>[]>([]);
  const [logs, setLogs] = React.useState<Record<string, unknown>[]>([]);
  const [wsName, setWsName] = React.useState("");
  const [inviteEmail, setInviteEmail] = React.useState("");
  const [inviteRole, setInviteRole] = React.useState("analyst");

  const loadAll = React.useCallback(async () => {
    const headers = { "X-User-Id": activeUserId, "X-Workspace-Id": activeWorkspace.id };
    const [uRes, rRes, wRes, lRes] = await Promise.all([
      fetch(`${API_BASE_URL}/iam/users`, { headers }).then((r) => (r.ok ? r.json() : { users: [] })),
      fetch(`${API_BASE_URL}/iam/roles`, { headers }).then((r) => (r.ok ? r.json() : { roles: [] })),
      fetch(`${API_BASE_URL}/iam/workspaces`, { headers }).then((r) => (r.ok ? r.json() : { workspaces: [] })),
      fetch(`${API_BASE_URL}/iam/audit-logs`, { headers }).then((r) => (r.ok ? r.json() : { logs: [] })),
    ]);
    setUsers(uRes.users ?? []);
    setRoles(rRes.roles ?? []);
    setWorkspaces(wRes.workspaces ?? []);
    setLogs(lRes.logs ?? []);
  }, [activeUserId, activeWorkspace.id]);

  React.useEffect(() => {
    let active = true;
    const headers = { "X-User-Id": activeUserId, "X-Workspace-Id": activeWorkspace.id };
    Promise.all([
      fetch(`${API_BASE_URL}/iam/users`, { headers }).then((r) => (r.ok ? r.json() : { users: [] })),
      fetch(`${API_BASE_URL}/iam/roles`, { headers }).then((r) => (r.ok ? r.json() : { roles: [] })),
      fetch(`${API_BASE_URL}/iam/workspaces`, { headers }).then((r) => (r.ok ? r.json() : { workspaces: [] })),
      fetch(`${API_BASE_URL}/iam/audit-logs`, { headers }).then((r) => (r.ok ? r.json() : { logs: [] })),
    ])
      .then(([uRes, rRes, wRes, lRes]) => {
        if (!active) return;
        setUsers(uRes.users ?? []);
        setRoles(rRes.roles ?? []);
        setWorkspaces(wRes.workspaces ?? []);
        setLogs(lRes.logs ?? []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [activeUserId, activeWorkspace.id]);

  const handleCreateWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wsName.trim()) return;
    const res = await fetch(`${API_BASE_URL}/iam/workspaces`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-User-Id": activeUserId, "X-Workspace-Id": activeWorkspace.id },
      body: JSON.stringify({ name: wsName.trim(), kind: "Team" }),
    });
    const d = await res.json();
    if (!res.ok) return toast.error(d.detail ?? "Permission denied");
    toast.success(`Created workspace "${d.name}" with ₹10,00,000 account ${d.default_account_id}`);
    setWsName("");
    await loadAll();
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    const res = await fetch(`${API_BASE_URL}/iam/workspaces/${encodeURIComponent(activeWorkspace.id)}/invite`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-User-Id": activeUserId, "X-Workspace-Id": activeWorkspace.id },
      body: JSON.stringify({ email: inviteEmail.trim(), display_name: inviteEmail.split("@")[0], role_id: inviteRole }),
    });
    const d = await res.json();
    if (!res.ok) return toast.error(d.detail ?? "Permission denied");
    toast.success(`Assigned ${d.email} as ${d.role_id}`);
    setInviteEmail("");
    await loadAll();
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Users, Roles, Workspaces & Audit Logs"
        description="Server-enforced multi-workspace RBAC, member invitations, suspension controls and immutable governance audit trail."
        badge={<StatusBadge label="Server-Side RBAC Active" tone="positive" dot />}
        actions={
          <Button variant="outline" size="sm" onClick={() => void loadAll()}>
            <RefreshCw className="size-3.5" />
            Refresh
          </Button>
        }
      />

      <Tabs defaultValue="workspaces" className="space-y-4">
        <TabsList className="bg-surface-2">
          <TabsTrigger value="workspaces" className="text-xs">Workspaces ({workspaces.length})</TabsTrigger>
          <TabsTrigger value="users" className="text-xs">Users ({users.length})</TabsTrigger>
          <TabsTrigger value="roles" className="text-xs">Roles Matrix ({roles.length})</TabsTrigger>
          <TabsTrigger value="audit" className="text-xs">Audit Logs ({logs.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="workspaces" className="space-y-4">
          <Card className="border-border bg-card">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold">Create Isolated Workspace</CardTitle>
              <CardDescription className="text-xs">Provisions a new tenant workspace with its own ₹10,00,000 simulated account</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateWorkspace} className="flex flex-wrap gap-2">
                <Input value={wsName} onChange={(e) => setWsName(e.target.value)} placeholder="e.g. Quant Prop Desk B" className="h-8 max-w-xs bg-surface-2 text-xs" />
                <Button type="submit" size="sm"><Plus className="size-3.5" />Create Workspace</Button>
              </form>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {workspaces.map((w) => (
              <Card key={String(w.id)} className="border-border bg-card">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-sm font-semibold">{String(w.name)}</CardTitle>
                    <StatusBadge label={String(w.kind)} tone="info" />
                  </div>
                  <CardDescription className="text-xs">
                    ID: <code>{String(w.id)}</code> · Account: <code>{String(w.default_account_id)}</code> · {String(w.member_count)} members
                  </CardDescription>
                </CardHeader>
              </Card>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="users" className="space-y-4">
          <Card className="border-border bg-card">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold">Invite / Assign Member to {activeWorkspace.name}</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleInvite} className="flex flex-wrap items-end gap-2">
                <div className="space-y-1">
                  <Label htmlFor="invite-role-email" className="text-xs">Email</Label>
                  <Input id="invite-role-email" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} placeholder="researcher@desk.in" className="h-8 w-56 bg-surface-2 text-xs" />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="invite-role-select" className="text-xs">Role</Label>
                  <Select value={inviteRole} onValueChange={setInviteRole}>
                    <SelectTrigger id="invite-role-select" className="h-8 w-44 bg-surface-2 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {roles.map((r) => (<SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>))}
                    </SelectContent>
                  </Select>
                </div>
                <Button type="submit" size="sm"><UserPlus className="size-3.5" />Assign Role</Button>
              </form>
            </CardContent>
          </Card>

          <div className="overflow-x-auto rounded-lg border border-border bg-card">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border bg-surface-2/60 text-[11px] text-subtle uppercase">
                  <th className="px-3 py-2">User</th>
                  <th className="px-3 py-2">Persona</th>
                  <th className="px-3 py-2">Default Mode</th>
                  <th className="px-3 py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {users.map((u) => (
                  <tr key={String(u.id)}>
                    <td className="px-3 py-2 font-medium text-foreground">
                      {String(u.display_name)} <span className="text-subtle">({String(u.email)})</span>
                    </td>
                    <td className="px-3 py-2 text-muted-foreground">{String(u.persona)}</td>
                    <td className="px-3 py-2 font-mono">{String(u.default_mode)}</td>
                    <td className="px-3 py-2">
                      <StatusBadge label={u.is_suspended ? "SUSPENDED" : "ACTIVE"} tone={u.is_suspended ? "negative" : "positive"} dot />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </TabsContent>

        <TabsContent value="roles" className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {roles.map((r) => (
            <Card key={r.id} className="border-border bg-card">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-1.5 text-sm font-semibold">
                  <ShieldCheck className="size-4 text-primary" />
                  {r.name} <span className="font-mono text-[11px] text-subtle">({r.id})</span>
                </CardTitle>
                <CardDescription className="text-xs">{r.description}</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-1">
                {r.permissions.map((p) => (
                  <span key={p} className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                    {p}
                  </span>
                ))}
              </CardContent>
            </Card>
          ))}
        </TabsContent>

        <TabsContent value="audit">
          <div className="overflow-x-auto rounded-lg border border-border bg-card">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border bg-surface-2/60 text-[11px] text-subtle uppercase">
                  <th className="px-3 py-2">Timestamp</th>
                  <th className="px-3 py-2">Actor</th>
                  <th className="px-3 py-2">Action</th>
                  <th className="px-3 py-2">Resource</th>
                  <th className="px-3 py-2 text-right">Outcome</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {logs.map((l) => (
                  <tr key={String(l.id)}>
                    <td className="px-3 py-2 text-subtle num">{formatDateTime(String(l.timestamp))}</td>
                    <td className="px-3 py-2 font-mono text-[11px]">{String(l.actor_user_id)} ({String(l.actor_role)})</td>
                    <td className="px-3 py-2 font-medium text-foreground">{String(l.action)}</td>
                    <td className="px-3 py-2 text-muted-foreground">{String(l.resource_type)} {l.resource_id ? `· ${String(l.resource_id)}` : ""}</td>
                    <td className="px-3 py-2 text-right">
                      <StatusBadge label={String(l.outcome)} tone={l.outcome === "ALLOWED" ? "positive" : "negative"} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
