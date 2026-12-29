import { supabase } from "@/integrations/supabase/client";
import { requestPublicPasswordReset } from "@/lib/api/account.functions";

export async function sendLoginPasswordReset(email: string) {
  return requestPublicPasswordReset({ data: { email: email.trim().toLowerCase() } });
}
export async function finishLoginPasswordReset(
  email: string,
  code: string,
  password: string,
  confirmation: string,
) {
  if (password.length < 8) throw new Error("Use at least 8 characters for your password.");
  if (password !== confirmation) throw new Error("Passwords must match.");
  if (!/^\d{6,10}$/.test(code.trim()))
    throw new Error("Enter the verification code from your email.");
  const normalized = email.trim().toLowerCase();
  const verified = await supabase.auth.verifyOtp({
    email: normalized,
    token: code.trim(),
    type: "recovery",
  });
  if (verified.error) throw verified.error;
  if (verified.data.user?.email?.toLowerCase() !== normalized)
    throw new Error("Could not verify this reset request.");
  const updated = await supabase.auth.updateUser({ password });
  if (updated.error) throw updated.error;
  const signedOut = await supabase.auth.signOut({ scope: "local" });
  if (signedOut.error) throw new Error("Password saved. Refresh this page to sign in again.");
}
