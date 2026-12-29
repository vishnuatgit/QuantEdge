"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, KeyRound, Lock, ShieldCheck, UserPlus } from "lucide-react";
import { toast } from "sonner";

import { BrandLogo } from "@/components/layout/brand-logo";
import { useQuantEdge } from "@/components/providers/quantedge-store";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ApiError, quantEdgeApi } from "@/lib/api-client";

const DEMO_CREDS = [
  { label: "Super Admin / PM", email: "vishnu@quantedge.demo", mode: "hybrid" },
  { label: "Developer (Python)", email: "rohan@quantedge.demo", mode: "developer" },
  { label: "Read-only Viewer", email: "kiran@quantedge.demo", mode: "visual" },
];

export default function LoginPage() {
  const router = useRouter();
  const { loginWithSession } = useQuantEdge();

  const [email, setEmail] = React.useState("vishnu@quantedge.demo");
  const [password, setPassword] = React.useState("");
  const [totpCode, setTotpCode] = React.useState("");
  const [mfaRequired, setMfaRequired] = React.useState(false);
  const [regName, setRegName] = React.useState("");
  const [regEmail, setRegEmail] = React.useState("");
  const [regPassword, setRegPassword] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const payload = await quantEdgeApi.authLogin({
        email,
        password,
        totp_code: mfaRequired && totpCode.trim() ? totpCode.trim() : undefined,
      });
      loginWithSession(payload);
      toast.success(`Signed in as ${payload.user.display_name} (JWT Session)`);
      router.push("/command-center");
    } catch (err) {
      if (
        err instanceof ApiError &&
        err.status === 403 &&
        typeof err.detail === "object" &&
        err.detail !== null &&
        (err.detail as { code?: string }).code === "MFA_REQUIRED"
      ) {
        setMfaRequired(true);
        toast.info("Enter your 6-digit authenticator code or a recovery code");
      } else {
        toast.error(err instanceof Error ? err.message : "Invalid email or password");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const payload = await quantEdgeApi.authRegister({
        display_name: regName,
        email: regEmail,
        password: regPassword,
        default_mode: "visual",
      });
      loginWithSession(payload);
      toast.success(`Account created with isolated ₹10,00,000 paper workspace`);
      router.push("/command-center");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-md space-y-5">
        <div className="flex items-center justify-between">
          <Link href="/command-center" className="flex items-center gap-2.5">
            <BrandLogo />
            <div>
              <div className="text-sm font-semibold tracking-tight text-foreground">QuantEdge</div>
              <div className="text-[11px] text-subtle">Quantitative Trading &amp; Paper Execution</div>
            </div>
          </Link>
          <Button variant="ghost" size="xs" asChild>
            <Link href="/command-center">
              <ArrowLeft className="size-3.5" />
              Back to Workspace
            </Link>
          </Button>
        </div>

        <Card className="border-border bg-card">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-base font-semibold">
                <Lock className="size-4 text-primary" />
                Account Access
              </CardTitle>
              <StatusBadge label="scrypt + HS256 JWT" tone="positive" dot />
            </div>
            <CardDescription className="text-xs">
              100% free self-hosted authentication with rotating HttpOnly refresh cookies and
              rate-limited login protection.
            </CardDescription>
          </CardHeader>

          <CardContent>
            <Tabs defaultValue="login" className="space-y-4">
              <TabsList className="grid w-full grid-cols-2 bg-surface-2">
                <TabsTrigger value="login" className="text-xs">Sign In</TabsTrigger>
                <TabsTrigger value="register" className="text-xs">Create Account</TabsTrigger>
              </TabsList>

              <TabsContent value="login" className="space-y-4">
                <form onSubmit={handleLogin} className="space-y-3 text-xs">
                  <div className="space-y-1">
                    <Label htmlFor="login-email" className="text-xs">Email</Label>
                    <Input
                      id="login-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      autoComplete="email"
                      className="h-9 bg-surface-2 text-xs"
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="login-password" className="text-xs">Password</Label>
                    <Input
                      id="login-password"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete="current-password"
                      placeholder="Enter password"
                      className="h-9 bg-surface-2 text-xs"
                      required
                    />
                  </div>
                  {mfaRequired && (
                    <div className="space-y-1">
                      <Label htmlFor="login-totp" className="text-xs">
                        Authenticator / Recovery Code
                      </Label>
                      <Input
                        id="login-totp"
                        value={totpCode}
                        onChange={(e) => setTotpCode(e.target.value)}
                        autoComplete="one-time-code"
                        placeholder="6-digit code or XXXX-XXXX"
                        className="h-9 bg-surface-2 font-mono text-xs"
                        required
                      />
                    </div>
                  )}
                  <Button type="submit" className="w-full" size="sm" disabled={busy}>
                    <KeyRound className="size-3.5" />
                    {busy ? "Signing in..." : "Sign In with JWT Session"}
                  </Button>
                </form>

                <details className="rounded-md border border-border/70 bg-surface-2/40 p-3">
                  <summary className="cursor-pointer text-[11px] font-medium text-muted-foreground hover:text-foreground">
                    Quick Sign-In (Seeded Workspace Accounts)
                  </summary>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {DEMO_CREDS.map((c) => (
                      <button
                        key={c.email}
                        type="button"
                        onClick={() => {
                          setEmail(c.email);
                          setPassword("QuantEdge@2026");
                        }}
                        className="inline-flex min-h-7 items-center rounded border border-border bg-surface px-2 py-1 text-[11px] font-medium text-foreground transition-colors hover:border-primary/50 hover:text-primary"
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>
                </details>
              </TabsContent>

              <TabsContent value="register">
                <form onSubmit={handleRegister} className="space-y-3 text-xs">
                  <div className="space-y-1">
                    <Label htmlFor="reg-name" className="text-xs">Full Name</Label>
                    <Input
                      id="reg-name"
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      placeholder="e.g. Meera Iyer"
                      className="h-9 bg-surface-2 text-xs"
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="reg-email" className="text-xs">Email</Label>
                    <Input
                      id="reg-email"
                      type="email"
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      autoComplete="email"
                      placeholder="you@example.com"
                      className="h-9 bg-surface-2 text-xs"
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="reg-password" className="text-xs">Password (min 8 chars)</Label>
                    <Input
                      id="reg-password"
                      type="password"
                      minLength={8}
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      autoComplete="new-password"
                      className="h-9 bg-surface-2 text-xs"
                      required
                    />
                  </div>
                  {mfaRequired && (
                    <div className="space-y-1">
                      <Label htmlFor="login-totp" className="text-xs">
                        Authenticator / Recovery Code
                      </Label>
                      <Input
                        id="login-totp"
                        value={totpCode}
                        onChange={(e) => setTotpCode(e.target.value)}
                        autoComplete="one-time-code"
                        placeholder="6-digit code or XXXX-XXXX"
                        className="h-9 bg-surface-2 font-mono text-xs"
                        required
                      />
                    </div>
                  )}
                  <Button type="submit" className="w-full" size="sm" disabled={busy}>
                    <UserPlus className="size-3.5" />
                    {busy ? "Provisioning Workspace..." : "Create Account (+ ₹10L Paper Account)"}
                  </Button>
                </form>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>

        <div className="flex items-center justify-center gap-2 text-[11px] text-subtle">
          <ShieldCheck className="size-3.5 text-positive" />
          Zero paid auth providers · Python stdlib scrypt + SQLite/PostgreSQL sessions
        </div>
      </div>
    </div>
  );
}
