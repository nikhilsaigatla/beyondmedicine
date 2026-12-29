import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useCurrentUser } from "@/hooks/use-current-user";
import {
  connectGoogleAccount,
  saveVerifiedPassword,
  sendPasswordVerificationCode,
} from "@/lib/portal/account-security";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CheckCircle2, KeyRound, Mail, Link2 } from "lucide-react";

export function AccountSecurityPanel() {
  const { data: me } = useCurrentUser();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [code, setCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState("");
  const googleIdentity = me?.user.identities?.find((identity) => identity.provider === "google");
  useEffect(() => {
    if (!cooldown) return;
    const timer = window.setTimeout(() => setCooldown((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update your account. Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card className="space-y-6 p-6">
      <section className="space-y-3">
        <h2 className="flex items-center gap-2 font-display text-2xl">
          <Link2 className="h-5 w-5 text-primary" />
          Connected accounts
        </h2>
        <p className="text-sm text-muted-foreground">
          Use Google or a password to sign in to this same membership account.
        </p>
        {googleIdentity ? (
          <p className="flex items-center gap-2 rounded-lg border p-3 text-sm">
            <CheckCircle2 className="h-4 w-4 text-primary" />
            Google connected
            {googleIdentity.identity_data?.email ? ` · ${googleIdentity.identity_data.email}` : ""}
          </p>
        ) : (
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => void run(() => connectGoogleAccount(window.location.origin))}
          >
            Connect Google account
          </Button>
        )}
      </section>
      <section className="space-y-3 border-t pt-6">
        <h2 className="flex items-center gap-2 font-display text-2xl">
          <KeyRound className="h-5 w-5 text-primary" />
          Set or change password
        </h2>
        <p className="text-sm text-muted-foreground">
          Google and invited accounts can add a password here. Request a verification code at{" "}
          {me?.user.email || "your confirmed email address"}, then enter it with your new password.
        </p>
        <Button
          variant="outline"
          disabled={busy || cooldown > 0}
          onClick={() =>
            void run(async () => {
              await sendPasswordVerificationCode();
              setCodeSent(true);
              setCode("");
              setCooldown(60);
              toast.success("Verification code sent. Check your email, including spam.");
            })
          }
        >
          <Mail className="mr-2 h-4 w-4" />
          {cooldown
            ? `Resend in ${cooldown}s`
            : codeSent
              ? "Resend verification code"
              : "Email verification code"}
        </Button>
        {codeSent && (
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              void run(async () => {
                await saveVerifiedPassword(password, confirm, code);
                setPassword("");
                setConfirm("");
                setCode("");
                setCodeSent(false);
                toast.success("Password saved. You can now sign in with your email and password.");
              });
            }}
          >
            <label className="block space-y-1 text-sm">
              Email verification code
              <Input
                autoComplete="one-time-code"
                inputMode="numeric"
                pattern="[0-9]{6,10}"
                minLength={6}
                maxLength={10}
                required
                value={code}
                onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
              />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block space-y-1 text-sm">
                New password
                <Input
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </label>
              <label className="block space-y-1 text-sm">
                Confirm password
                <Input
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  required
                  value={confirm}
                  onChange={(event) => setConfirm(event.target.value)}
                />
              </label>
            </div>
            <Button disabled={busy}>{busy ? "Saving…" : "Verify code and save password"}</Button>
          </form>
        )}
      </section>
      {error && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
        >
          {error}
        </p>
      )}
    </Card>
  );
}
