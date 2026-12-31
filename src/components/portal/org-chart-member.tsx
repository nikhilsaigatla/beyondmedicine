import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { orgChartMemberName, type OrgChartMember } from "@/lib/portal/org-chart";
import { cn } from "@/lib/utils";

export function OrgChartAvatar({
  name,
  photo,
  className,
}: {
  name: string;
  photo?: string | null;
  className?: string;
}) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("");
  return (
    <Avatar aria-hidden="true" className={cn("size-8 border border-primary/20", className)}>
      <AvatarImage src={photo ?? undefined} alt="" draggable={false} />
      <AvatarFallback className="bg-primary/10 text-xs font-semibold text-primary uppercase">
        {initials}
      </AvatarFallback>
    </Avatar>
  );
}

export function OrgChartMemberDetails({ member }: { member: OrgChartMember }) {
  const name = orgChartMemberName(member);
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <OrgChartAvatar name={name} photo={member.avatar_url} />
      <span className="min-w-0 wrap-break-word">
        <span className="block font-medium">{name}</span>
        <span className="block text-xs text-muted-foreground">
          {member.matched_email || `@${member.username}`}
        </span>
      </span>
    </span>
  );
}
