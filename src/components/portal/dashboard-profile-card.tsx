import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Camera, Trash2 } from "lucide-react";
import { useCurrentUser } from "@/hooks/use-current-user";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";

export function DashboardProfileCard() {
  const { data: me } = useCurrentUser();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  if (!me) return null;
  const name = me.profile?.full_name || me.user.email || "Member";
  async function save(file?: File) {
    if (!me) return;
    setBusy(true);
    try {
      let avatar: string | null = null;
      if (file) {
        if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type) || file.size > 5 * 1024 * 1024)
          throw new Error("Choose a JPG, PNG, WebP, or GIF image up to 5 MB.");
        const ext = file.type.split("/")[1];
        const path = `profiles/${me.user.id}/${crypto.randomUUID()}.${ext}`;
        const upload = await supabase.storage
          .from("leadership-photos")
          .upload(path, file, { contentType: file.type });
        if (upload.error) throw upload.error;
        avatar = supabase.storage.from("leadership-photos").getPublicUrl(path).data.publicUrl;
      }
      const { data, error } = await supabase
        .from("profiles")
        .update({ avatar_url: avatar })
        .eq("id", me.user.id)
        .select("id")
        .single();
      if (error) throw error;
      if (!data) throw new Error("Could not save your profile photo.");
      await qc.invalidateQueries();
      toast.success(file ? "Profile photo saved" : "Profile photo removed");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update your profile photo");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card className="flex flex-wrap items-center gap-4 p-4">
      <Avatar className="h-14 w-14">
        <AvatarImage src={me.profile?.avatar_url ?? undefined} alt={name} />
        <AvatarFallback>{name.slice(0, 2).toUpperCase()}</AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1">
        <p className="font-medium">Your profile photo</p>
        <p className="text-xs text-muted-foreground">
          Only the photo you choose here appears across the portal.
        </p>
      </div>
      <label
        className={`inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm ${busy ? "pointer-events-none opacity-50" : "hover:bg-muted"}`}
      >
        <Camera className="h-4 w-4" />
        {busy ? "Saving…" : "Choose photo"}
        <input
          aria-label="Choose profile photo"
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          disabled={busy}
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void save(file);
            event.target.value = "";
          }}
        />
      </label>
      {me.profile?.avatar_url && (
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => void save()}>
          <Trash2 className="mr-2 h-4 w-4" />
          Remove
        </Button>
      )}
    </Card>
  );
}
