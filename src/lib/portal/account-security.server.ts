import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getServerConfig } from "@/lib/config.server";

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
    body: JSON.stringify({
      sender: { email: config.brevoSenderEmail, name: config.brevoSenderName },
      to: [{ email: data.user.email }],
      subject: "Your Beyond Medicine verification code",
      textContent: `Your password verification code is: ${code}\n\nEnter this one-time code in your Beyond Medicine account settings to set or change your password. If you did not request this, ignore this email. Your password has not changed.`,
    }),
  });
  if (!response.ok)
    throw new Error("Could not send your verification email. Please try again in one minute.");
  return { sent: true };
}
