import { createMiddleware } from "@tanstack/react-start";
import { requireSupabaseAuth as verifySupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Attach the current session to every authenticated RPC; keep verification on the server. */
export const requireSupabaseAuth = createMiddleware({ type: "function" })
  .middleware([verifySupabaseAuth])
  .client(async ({ next }) => {
    const { supabase } = await import("@/integrations/supabase/client");
    const { data, error } = await supabase.auth.getSession();
    if (error) throw error;
    if (!data.session) throw new Error("Sign in before performing this action.");
    const authenticatedHeaders = new Headers();
    authenticatedHeaders.set("Authorization", `Bearer ${data.session.access_token}`);
    return next({ headers: authenticatedHeaders });
  });
