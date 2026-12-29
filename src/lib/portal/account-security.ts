import { supabase } from "@/integrations/supabase/client";
import { requestPasswordVerificationCode } from "@/lib/api/account.functions";

export async function sendPasswordVerificationCode() {
  const { data, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!data.user?.email_confirmed_at || !data.user.email)
    throw new Error("Confirm your email address before changing your password.");
  const session = await supabase.auth.getSession();
  if (session.error) throw session.error;
  if (!session.data.session) throw new Error("Sign in before requesting a code.");
  await requestPasswordVerificationCode({
    headers: { Authorization: `Bearer ${session.data.session.access_token}` },
  });
}

export async function saveVerifiedPassword(password: string, confirmation: string, code: string) {
  if (password.length < 8) throw new Error("Use at least 8 characters for your password.");
  if (password !== confirmation) throw new Error("Passwords must match.");
  if (!/^\d{6,10}$/.test(code.trim()))
    throw new Error("Enter the verification code from your email.");
  const current = await supabase.auth.getUser();
  if (current.error) throw current.error;
  if (!current.data.user?.email) throw new Error("Sign in before changing your password.");
  // Verify the recovery OTP even for recently signed-in users. Native password-change
  // nonces can be skipped by Auth for fresh sessions; a recovery OTP is always checked.
  const verified = await supabase.auth.verifyOtp({
    email: current.data.user.email,
    token: code.trim(),
    type: "recovery",
  });
  if (verified.error) throw verified.error;
  if (verified.data.user?.id !== current.data.user.id)
    throw new Error("This code belongs to a different account. Sign in again.");
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
}

export async function connectGoogleAccount(origin: string) {
  const { error } = await supabase.auth.linkIdentity({
    provider: "google",
    options: {
      redirectTo: new URL("/portal/settings", origin).toString(),
      queryParams: { prompt: "select_account" },
    },
  });
  if (error) throw error;
}
