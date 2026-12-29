import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/lib/api/portal-auth.middleware";
import { z } from "zod";

export const requestPasswordVerificationCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { deliverPasswordVerificationCode } =
      await import("@/lib/portal/account-security.server");
    return deliverPasswordVerificationCode(context.userId);
  });

export const requestPublicPasswordReset = createServerFn({ method: "POST" })
  .validator(z.object({ email: z.string().trim().email().max(320) }))
  .handler(async ({ data }) => {
    const { getRequest } = await import("@tanstack/react-start/server");
    const { requestPasswordResetForEmail } = await import("@/lib/portal/account-security.server");
    const headers = getRequest().headers;
    const ip = (
      headers.get("x-vercel-forwarded-for") ||
      headers.get("cf-connecting-ip") ||
      headers.get("x-forwarded-for") ||
      "unknown"
    )
      .split(",")[0]
      .trim();
    return requestPasswordResetForEmail(data.email, ip);
  });
