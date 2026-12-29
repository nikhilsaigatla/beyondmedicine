import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const requestPasswordVerificationCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { deliverPasswordVerificationCode } =
      await import("@/lib/portal/account-security.server");
    return deliverPasswordVerificationCode(context.userId);
  });
