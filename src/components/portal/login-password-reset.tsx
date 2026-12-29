import { useEffect, useState } from "react";
import { sendLoginPasswordReset, finishLoginPasswordReset } from "@/lib/portal/password-recovery";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function LoginPasswordReset({
  initialEmail,
  onSuccess,
}: {
  initialEmail: string;
  onSuccess: (email: string) => void;
}) {
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [cooldown, setCooldown] = useState(0);
  useEffect(() => {
    if (!cooldown) return;
    const timer = window.setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);
  async function send() {
    setBusy(true);
    setError("");
    try {
      await sendLoginPasswordReset(email);
      setSent(true);
      setCooldown(60);
      setCode("");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not request a password reset.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!sent) {
          void send();
          return;
        }
        setBusy(true);
        setError("");
        void (async () => {
          try {
            await finishLoginPasswordReset(email, code, password, confirmation);
            onSuccess(email.trim().toLowerCase());
          } catch (error) {
            setError(error instanceof Error ? error.message : "Could not reset your password.");
          } finally {
            setBusy(false);
          }
        })();
      }}
    >
      <label className="block space-y-1 text-sm">
        Account email
        <Input
          type="email"
          autoComplete="email"
          required
          maxLength={320}
          readOnly={sent}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
      </label>
      {sent && (
        <>
          <p role="status" className="rounded-lg bg-muted p-3 text-sm">
            If an account matches this email, a reset code has been sent. Check your inbox and spam
            folder.
          </p>
          <label className="block space-y-1 text-sm">
            Verification code
            <Input
              required
              autoComplete="one-time-code"
              inputMode="numeric"
              pattern="[0-9]{6,10}"
              minLength={6}
              maxLength={10}
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1 text-sm">
              New password
              <Input
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </label>
            <label className="block space-y-1 text-sm">
              Confirm password
              <Input
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
              />
            </label>
          </div>
        </>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button className="w-full" disabled={busy}>
        {busy ? "Please wait…" : sent ? "Verify code and reset password" : "Email a reset code"}
      </Button>
      {sent && (
        <div className="flex flex-wrap justify-between gap-2">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={busy || cooldown > 0}
            onClick={() => void send()}
          >
            {cooldown ? `Resend in ${cooldown}s` : "Resend code"}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={() => {
              setSent(false);
              setCode("");
              setPassword("");
              setConfirmation("");
              setError("");
            }}
          >
            Use another email
          </Button>
        </div>
      )}
    </form>
  );
}
