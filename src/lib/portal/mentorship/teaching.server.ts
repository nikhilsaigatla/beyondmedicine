import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export async function loadTeachingMaterials(client: SupabaseClient<Database>, userId: string) {
  const [access, profile, roles] = await Promise.all([
    client.rpc("has_full_access", { _user_id: userId }),
    client.from("profiles").select("status").eq("id", userId).maybeSingle(),
    client.from("user_roles").select("role").eq("user_id", userId),
  ]);
  if (access.error || profile.error || roles.error)
    throw new Error("Could not verify teaching access. Please try again.");
  if (
    !access.data ||
    profile.data?.status !== "active" ||
    !roles.data?.some((r) => ["mentor", "officer", "executive", "super_admin"].includes(r.role))
  )
    throw new Error("An active mentor or officer account is required.");
  const { default: materials } = await import("./teaching.server.json");
  return materials;
}
