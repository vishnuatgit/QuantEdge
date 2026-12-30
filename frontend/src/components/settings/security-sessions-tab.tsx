"use client";

import * as React from "react";
import Link from "next/link";
import { CheckCircle2, KeyRound, LogOut, RefreshCw, Shield, ShieldCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { useQuantEdge } from "@/components/providers/quantedge-store";
import { ApiKeysCard } from "@/components/settings/api-keys-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  quantEdgeApi,
  type BackendAuditChainStatus,
  type BackendSecurityPosture,
  type ComplianceReadinessResponse,
} from "@/lib/api-client";

interface SessionItem {
  id: string;
  user_agent: string;
  revoked: boolean;
  expires_at: string;
  created_at: string;
}

export function SecuritySessionsTab() {
  const {
    authMode,
    isAuthenticated,
    loginWithSession,
    logoutSession,
    activeUserId,
    activeWorkspace,
  } = useQuantEdge();

  const [sessions, setSessions] = React.useState<SessionItem[]>([]);
  const [loadingSessions, setLoadingSessions] = React.useState(false);
  const [revokingId, setRevokingId] = React.useState<string | null>(null);
  const [confirmRevokeAll, setConfirmRevokeAll] = React.useState(false);

  const [currentPassword, setCurrentPassword] = React.useState("");
  const [newPassword, setNewPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [revokeOthers, setRevokeOthers] = React.useState(true);
  const [savingPw, setSavingPw] = React.useState(false);
  const [posture, setPosture] = React.useState<BackendSecurityPosture | null>(null);
  const [verifyingChain, setVerifyingChain] = React.useState(false);
  const [chainCheck, setChainCheck] = React.useState<BackendAuditChainStatus | null>(null);
  const [compliance, setCompliance] = React.useState<ComplianceReadinessResponse | null>(null);

  // RFC 6238 TOTP 2FA state
  const [mfaEnabled, setMfaEnabled] = React.useState(false);
  const [mfaRemaining, setMfaRemaining] = React.useState(0);
  const [mfaSecret, setMfaSecret] = React.useState<string | null>(null);
  const [mfaUri, setMfaUri] = React.useState<string | null>(null);
  const [mfaCode, setMfaCode] = React.useState("");
  const [mfaRecoveryCodes, setMfaRecoveryCodes] = React.useState<string[] | null>(null);
  const [mfaDisablePw, setMfaDisablePw] = React.useState("");
  const [mfaDisableCode, setMfaDisableCode] = React.useState("");
  const [mfaBusy, setMfaBusy] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    quantEdgeApi
      .getSecurityPosture()
      .then((res) => {
        if (!active) return;
        setPosture(res);
        setChainCheck(res.audit_chain);
      })
      .catch(() => {});
    quantEdgeApi
      .getComplianceReadiness()
      .then((res) => {
        if (active) setCompliance(res);
      })
      .catch(() => {});
    quantEdgeApi
      .auth2faStatus()
      .then((res) => {
        if (!active) return;
        setMfaEnabled(res.enabled);
        setMfaRemaining(res.recovery_codes_remaining);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [activeUserId, activeWorkspace.id, authMode]);

  const handleSetup2fa = async () => {
    setMfaBusy(true);
    try {
      const res = await quantEdgeApi.auth2faSetup();
      setMfaSecret(res.secret);
      setMfaUri(res.otpauth_uri);
      setMfaRecoveryCodes(null);
      toast.info("Scan or copy the Base32 secret into your authenticator app");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to start 2FA setup");
    } finally {
      setMfaBusy(false);
    }
  };

  const handleEnable2fa = async (e: React.FormEvent) => {
    e.preventDefault();
    setMfaBusy(true);
    try {
      const res = await quantEdgeApi.auth2faEnable(mfaCode);
      setMfaEnabled(true);
      setMfaRecoveryCodes(res.recovery_codes);
      setMfaRemaining(res.recovery_codes.length);
      setMfaCode("");
      toast.success("2FA enabled — save your 8 one-time recovery codes!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Invalid 6-digit code");
    } finally {
      setMfaBusy(false);
    }
  };

  const handleDisable2fa = async (e: React.FormEvent) => {
    e.preventDefault();
    setMfaBusy(true);
    try {
      await quantEdgeApi.auth2faDisable(mfaDisablePw, mfaDisableCode);
      setMfaEnabled(false);
      setMfaSecret(null);
      setMfaUri(null);
      setMfaRecoveryCodes(null);
      setMfaRemaining(0);
      setMfaDisablePw("");
      setMfaDisableCode("");
      toast.info("Two-factor authentication disabled");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to disable 2FA");
    } finally {
      setMfaBusy(false);
    }
  };

  const handleVerifyChain = async () => {
    setVerifyingChain(true);
    try {
      const res = await quantEdgeApi.verifyAuditLogs();
      setChainCheck(res);
      if (res.intact) {
        toast.success(`Audit chain verified intact (${res.chained_entries} chained entries)`);
      } else {
        toast.error(`Tamper detected at audit row #${res.first_broken_id}`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not verify audit trail (requires audit:read)");
    } finally {
      setVerifyingChain(false);
    }
  };

  const loadSessions = React.useCallback(async () => {
    setLoadingSessions(true);
    try {
      const res = await quantEdgeApi.authListSessions();
      setSessions(res.sessions);
    } catch {
      setSessions([]);
    } finally {
      setLoadingSessions(false);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    quantEdgeApi
      .authListSessions()
      .then((res) => {
        if (active) setSessions(res.sessions);
      })
      .catch(() => {
        if (active) setSessions([]);
      });
    return () => {
      active = false;
    };
  }, [activeUserId, activeWorkspace.id, authMode]);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword) {
      toast.error("Enter your current password.");
      return;
    }
    if (newPassword.length < 8) {
      toast.error("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("New password and confirmation do not match.");
      return;
    }
    if (newPassword === currentPassword) {
      toast.error("New password must differ from your current password.");
      return;
    }

    setSavingPw(true);
    try {
      const res = await quantEdgeApi.authChangePassword({
        current_password: currentPassword,
        new_password: newPassword,
        revoke_other_sessions: revokeOthers,
      });
      loginWithSession(res);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toast.success(
        revokeOthers
          ? `Password updated · ${res.revoked_other_sessions} prior session(s) revoked`
          : "Password updated successfully",
      );
      await loadSessions();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update password");
    } finally {
      setSavingPw(false);
    }
  };

  const handleRevokeOne = async (sessionId: string) => {
    setRevokingId(sessionId);
    try {
      await quantEdgeApi.authRevokeSession(sessionId);
      toast.success("Session revoked");
      await loadSessions();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to revoke session");
    } finally {
      setRevokingId(null);
    }
  };

  const handleRevokeAll = async () => {
    try {
      const res = await quantEdgeApi.authRevokeAllSessions();
      setConfirmRevokeAll(false);
      await logoutSession();
      toast.success(`Revoked ${res.revoked_sessions} session(s) and signed out`);
      await loadSessions();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to revoke all sessions");
    }
  };

  const activeCount = sessions.filter((s) => !s.revoked).length;

  return (
    <div className="space-y-4">
      {/* Password Change Card */}
      <Card className="border-border bg-card">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <KeyRound className="size-4 text-primary" />
                Change Password
              </CardTitle>
              <CardDescription className="mt-1 text-xs">
                Passwords are salted &amp; hashed with Python stdlib <code>scrypt</code> (zero paid auth services).
              </CardDescription>
            </div>
            <StatusBadge
              label={isAuthenticated ? "JWT Session" : "Local Workspace Mode"}
              tone={isAuthenticated ? "positive" : "warning"}
              dot
            />
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleChangePassword} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="qe-cur-pw" className="text-xs">
                  Current Password
                </Label>
                <Input
                  id="qe-cur-pw"
                  type="password"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="h-8 bg-surface-2 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="qe-new-pw" className="text-xs">
                  New Password (min 8)
                </Label>
                <Input
                  id="qe-new-pw"
                  type="password"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="h-8 bg-surface-2 text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="qe-cnf-pw" className="text-xs">
                  Confirm New Password
                </Label>
                <Input
                  id="qe-cnf-pw"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="h-8 bg-surface-2 text-xs"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border/60 bg-surface-2/40 px-3 py-2 text-xs">
              <div>
                <div className="font-medium text-foreground">Revoke other active sessions</div>
                <div className="text-[11px] text-subtle">
                  Invalidates prior refresh cookies and issues a fresh session for this browser
                </div>
              </div>
              <Switch aria-label="Revoke other active sessions" checked={revokeOthers} onCheckedChange={setRevokeOthers} />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button type="submit" size="sm" disabled={savingPw}>
                <KeyRound className="size-3.5" />
                {savingPw ? "Updating..." : "Update Password"}
              </Button>
              {!isAuthenticated && (
                <Button asChild variant="outline" size="sm">
                  <Link href="/login">Sign in with JWT</Link>
                </Button>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Active Sessions Card */}
      <Card className="border-border bg-card">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <Shield className="size-4 text-primary" />
                Active Refresh Sessions ({activeCount} active)
              </CardTitle>
              <CardDescription className="mt-1 text-xs">
                SHA-256 hashed rotating <code>HttpOnly</code> refresh sessions linked to your account.
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => void loadSessions()}
                disabled={loadingSessions}
              >
                <RefreshCw className="size-3.5" />
                Refresh
              </Button>
              {!confirmRevokeAll ? (
                <Button
                  variant="outline"
                  size="sm"
                  className="text-negative hover:text-negative"
                  onClick={() => setConfirmRevokeAll(true)}
                  disabled={activeCount === 0}
                >
                  <LogOut className="size-3.5" />
                  Revoke All
                </Button>
              ) : (
                <div className="flex items-center gap-1.5 rounded-md border border-negative/40 bg-negative/10 px-2 py-1 text-xs">
                  <span className="font-medium text-negative">Sign out everywhere?</span>
                  <Button size="xs" variant="destructive" onClick={() => void handleRevokeAll()}>
                    Confirm
                  </Button>
                  <Button size="xs" variant="ghost" onClick={() => setConfirmRevokeAll(false)}>
                    Cancel
                  </Button>
                </div>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-2 text-xs">
          {sessions.length === 0 ? (
            <div className="rounded-md border border-border/60 bg-surface-2/40 px-3 py-4 text-center text-muted-foreground">
              {loadingSessions
                ? "Loading sessions..."
                : "No persisted refresh sessions found for this account yet. Sign in at /login to create a JWT session."}
            </div>
          ) : (
            <div className="space-y-2">
              {sessions.map((s) => (
                <div
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/60 bg-surface-2/40 px-3 py-2"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] font-medium text-foreground">
                        {s.id}
                      </span>
                      <StatusBadge
                        label={s.revoked ? "Revoked" : "Active"}
                        tone={s.revoked ? "neutral" : "positive"}
                        dot
                      />
                    </div>
                    <div className="truncate text-[11px] text-subtle">
                      {s.user_agent || "API / Unknown client"}
                    </div>
                    <div className="text-[10px] text-subtle tabular-nums">
                      Created: {s.created_at.replace("T", " ").slice(0, 19)} UTC · Expires:{" "}
                      {s.expires_at.replace("T", " ").slice(0, 19)} UTC
                    </div>
                  </div>
                  {!s.revoked && (
                    <Button
                      variant="ghost"
                      size="xs"
                      className="text-negative hover:text-negative"
                      disabled={revokingId === s.id}
                      onClick={() => void handleRevokeOne(s.id)}
                    >
                      <Trash2 className="size-3.5" />
                      {revokingId === s.id ? "Revoking..." : "Revoke"}
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Defense-in-Depth Security Posture & Tamper-Evident Audit Chain */}
      {posture && (
        <Card className="border-border bg-card">
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                  <ShieldCheck className="size-4 text-primary" />
                  Defense-in-Depth Security Posture &amp; Audit Chain
                </CardTitle>
                <CardDescription className="mt-1 text-xs">
                  Active defense-in-depth security controls + SHA-256 hash-chained tamper-evident audit trail
                </CardDescription>
              </div>
              <Button
                variant="outline"
                size="xs"
                disabled={verifyingChain}
                onClick={() => void handleVerifyChain()}
              >
                <CheckCircle2 className="size-3.5" />
                {verifyingChain ? "Verifying..." : "Verify Audit Trail"}
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            {chainCheck && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-surface-2 px-3 py-2">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge
                    label={chainCheck.intact ? "AUDIT CHAIN INTACT" : "TAMPER DETECTED"}
                    tone={chainCheck.intact ? "positive" : "negative"}
                    dot
                  />
                  <span className="text-muted-foreground num">
                    {chainCheck.chained_entries} / {chainCheck.total_entries} chained rows
                  </span>
                </div>
                <span className="font-mono text-[10px] text-subtle">
                  SHA-256: {chainCheck.latest_hash.slice(0, 16)}…
                </span>
              </div>
            )}

            {posture.telemetry && (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5 num">
                {[
                  { label: "WAF Probes Blocked", value: posture.telemetry.blocked_waf_probes ?? 0 },
                  { label: "CSRF Blocked", value: posture.telemetry.blocked_csrf ?? 0 },
                  { label: "Rate Limits", value: posture.telemetry.blocked_rate_limit ?? 0 },
                  { label: "Oversized Payloads", value: posture.telemetry.blocked_payload_too_large ?? 0 },
                  { label: "IP Allowlist Blocks", value: posture.telemetry.blocked_ip_allowlist ?? 0 },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-md border border-border/60 bg-surface px-2.5 py-2"
                  >
                    <div className="text-[10px] text-subtle">{stat.label}</div>
                    <div className="mt-0.5 font-mono text-sm font-semibold text-foreground">
                      {stat.value}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {posture.layers.map((layer) => {
                const isOk =
                  layer.status === "ACTIVE" || layer.status === "INTACT";
                return (
                  <div
                    key={layer.id}
                    className="flex items-center justify-between gap-2 rounded-md border border-border/60 bg-surface-2/40 px-3 py-2"
                  >
                    <span className="min-w-0 flex-1 font-medium leading-snug text-foreground">
                      {layer.name}
                    </span>
                    <div className="shrink-0">
                      <StatusBadge
                        label={layer.status}
                        tone={isOk ? "positive" : layer.status === "TAMPERED" ? "negative" : "info"}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {compliance && (
        <Card className="border-border bg-card">
          <CardHeader className="pb-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                  <ShieldCheck className="size-4 text-primary" />
                  SEBI Retail Algo &amp; 15-System Platform Readiness
                </CardTitle>
                <CardDescription className="text-xs">
                  Architecture coverage across all 15 institutional modules (v{compliance.app_version})
                </CardDescription>
              </div>
              <StatusBadge label={`${compliance.active_systems_count} / 15 Systems`} tone="positive" dot />
            </div>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {compliance.sebi_controls.map((c) => (
                <div
                  key={c.id}
                  className="space-y-1 rounded-md border border-border/60 bg-surface-2/40 px-3 py-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="min-w-0 flex-1 font-medium text-foreground">{c.control}</span>
                    <StatusBadge
                      label={c.status}
                      tone={
                        c.status === "PASS"
                          ? "positive"
                          : c.status === "BROKER_SIDE"
                            ? "info"
                            : "warning"
                      }
                    />
                  </div>
                  <p className="text-[11px] text-subtle">{c.note}</p>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-subtle">{compliance.disclaimer}</p>
          </CardContent>
        </Card>
      )}

      {/* RFC 6238 TOTP Two-Factor Authentication */}
      <Card className="border-border bg-card">
        <CardHeader className="pb-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <KeyRound className="size-4 text-primary" />
                Two-Factor Authentication (TOTP Authenticator App)
              </CardTitle>
              <CardDescription className="text-xs">
                RFC 6238 HMAC-SHA1 2FA compatible with Google Authenticator, Authy &amp; 1Password
              </CardDescription>
            </div>
            <StatusBadge
              label={mfaEnabled ? `ENABLED (${mfaRemaining} recovery)` : "NOT ENABLED"}
              tone={mfaEnabled ? "positive" : "neutral"}
              dot
            />
          </div>
        </CardHeader>
        <CardContent className="space-y-3 text-xs">
          {!mfaEnabled && !mfaSecret && (
            <Button type="button" size="sm" variant="outline" disabled={mfaBusy} onClick={() => void handleSetup2fa()}>
              Set Up Authenticator App
            </Button>
          )}

          {!mfaEnabled && mfaSecret && (
            <form onSubmit={handleEnable2fa} className="space-y-3 rounded-md border border-border bg-surface-2/40 p-3">
              <div className="space-y-1">
                <div className="text-[11px] text-subtle">Manual Entry Secret (Base32)</div>
                <code className="block break-all rounded bg-surface px-2.5 py-1.5 font-mono text-xs text-primary">
                  {mfaSecret}
                </code>
              </div>
              {mfaUri && (
                <div className="space-y-1">
                  <div className="text-[11px] text-subtle">otpauth:// URI</div>
                  <code className="block break-all rounded bg-surface px-2.5 py-1.5 font-mono text-[10px] text-muted-foreground">
                    {mfaUri}
                  </code>
                </div>
              )}
              <div className="flex flex-wrap items-end gap-2">
                <div className="w-40 space-y-1">
                  <Label htmlFor="totp-verify-code" className="text-xs">6-Digit Code</Label>
                  <Input
                    id="totp-verify-code"
                    value={mfaCode}
                    onChange={(e) => setMfaCode(e.target.value)}
                    placeholder="123456"
                    className="h-8 bg-surface text-xs font-mono"
                    required
                  />
                </div>
                <Button type="submit" size="sm" disabled={mfaBusy}>
                  Verify &amp; Enable 2FA
                </Button>
              </div>
            </form>
          )}

          {mfaRecoveryCodes && (
            <div className="space-y-2 rounded-md border border-warning/40 bg-warning/10 p-3">
              <div className="font-semibold text-warning">Save Your One-Time Recovery Codes</div>
              <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px] text-foreground sm:grid-cols-4">
                {mfaRecoveryCodes.map((c) => (
                  <span key={c} className="rounded bg-surface px-2 py-1 text-center">{c}</span>
                ))}
              </div>
            </div>
          )}

          {mfaEnabled && (
            <form onSubmit={handleDisable2fa} className="flex flex-wrap items-end gap-2 rounded-md border border-border/60 bg-surface-2/40 p-3">
              <div className="w-48 space-y-1">
                <Label htmlFor="totp-disable-pw" className="text-xs">Current Password</Label>
                <Input id="totp-disable-pw" type="password" value={mfaDisablePw} onChange={(e) => setMfaDisablePw(e.target.value)} className="h-8 bg-surface text-xs" required />
              </div>
              <div className="w-40 space-y-1">
                <Label htmlFor="totp-disable-code" className="text-xs">TOTP / Recovery Code</Label>
                <Input id="totp-disable-code" value={mfaDisableCode} onChange={(e) => setMfaDisableCode(e.target.value)} className="h-8 bg-surface text-xs font-mono" required />
              </div>
              <Button type="submit" variant="destructive" size="sm" disabled={mfaBusy}>
                Disable 2FA
              </Button>
            </form>
          )}
        </CardContent>
      </Card>

      <ApiKeysCard />
    </div>
  );
}
