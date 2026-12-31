import { Link } from "@tanstack/react-router";
import { Card } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";

export function LeadershipManager() {
  return (
    <Card className="space-y-3 p-6">
      <h2 className="font-display text-2xl text-ink">Public leadership roster</h2>
      <p className="text-sm text-muted-foreground">
        Edit leadership roles in the org chart. Changes there flow to the public Leadership page.
      </p>
      <div>
        <Link to="/portal/org-chart" className={buttonVariants()}>
          Open org chart
        </Link>
      </div>
    </Card>
  );
}
