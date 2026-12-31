import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/lib/api/portal-auth.middleware";

export const getTeachingMaterials = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { loadTeachingMaterials } = await import("@/lib/portal/mentorship/teaching.server");
    return loadTeachingMaterials(context.supabase, context.userId);
  });
