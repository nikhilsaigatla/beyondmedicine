import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getServerConfig } from "@/lib/config.server";
import { createHmac } from "node:crypto";

export async function deliverPasswordVerificationCode(userId: string) {
  const config = getServerConfig();
  if (!config.brevoApiKey || !config.brevoSenderEmail || !config.portalUrl)
    throw new Error(
      "Account verification email is not configured. Contact Beyond Medicine support.",
    );
  const { data, error } = await supabaseAdmin.auth.admin.getUserById(userId);
  if (error) throw error;
  if (!data.user?.email || !data.user.email_confirmed_at)
    throw new Error("Confirm your email address before changing your password.");
  const lease = await supabaseAdmin.rpc("portal_claim_password_code", { _user: userId });
  if (lease.error) throw lease.error;
  if (!lease.data) throw new Error("Please wait one minute before requesting another code.");
  // Auth generates and verifies the one-time recovery code. It is delivered through
  // our existing mail provider and is never returned to the requesting browser.
  const generated = await supabaseAdmin.auth.admin.generateLink({
    type: "recovery",
    email: data.user.email,
    options: { redirectTo: new URL("/portal/settings", config.portalUrl).toString() },
  });
  if (generated.error) throw generated.error;
  const code = generated.data.properties?.email_otp;
  if (generated.data.user?.id !== userId || !code || !/^\d{6,10}$/.test(code))
    throw new Error("Could not generate an account verification code.");
  const response = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "Content-Type": "application/json", "api-key": config.brevoApiKey },
    signal: AbortSignal.timeout(15000),
    body: JSON.stringify({
      sender: { email: config.brevoSenderEmail, name: config.brevoSenderName },
      to: [{ email: data.user.email }],
      subject: "Your Beyond Medicine verification code",
      textContent: `Your password verification code is: ${code}\n\nEnter this one-time code in the password reset form on the Beyond Medicine sign-in page, or in your account settings. If you did not request this, ignore this email. Your password has not changed.`,
    }),
  });
  if (!response.ok) {
    console.error("Brevo rejected a password verification email.", { status: response.status });
    if (response.status === 401 || response.status === 403)
      throw new Error(
        "Password verification email is temporarily unavailable. Contact Beyond Medicine support.",
      );
    throw new Error("Could not send your verification email. Please try again in one minute.");
  }
  return { sent: true };
}

export async function requestPasswordResetForEmail(email: string, ip: string) {
  const started = Date.now();
  const config = getServerConfig();
  const secret = config.notificationSecret || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret || !config.brevoApiKey || !config.brevoSenderEmail || !config.portalUrl)
    throw new Error(
      "Password reset is temporarily unavailable. Please contact Beyond Medicine support.",
    );
  const normalized = email.trim().toLowerCase();
  const key = (value: string) => createHmac("sha256", secret).update(value).digest("hex");
  try {
    const lease = await supabaseAdmin.rpc("portal_claim_password_recovery", {
      _email: normalized,
      _email_key: key("email:" + normalized),
      _ip_key: key("ip:" + ip),
    });
    if (lease.error) throw lease.error;
    if (lease.data) await deliverPasswordVerificationCode(lease.data);
  } catch {
    // Never disclose whether a recipient exists, is unconfirmed, is throttled,
    // or had a provider failure. Detailed recipient data is not logged.
    console.error("A password recovery request could not be delivered.");
  }
  await new Promise((resolve) => setTimeout(resolve, Math.max(0, 600 - (Date.now() - started))));
  return { accepted: true };
}
