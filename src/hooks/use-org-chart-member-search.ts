import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { OrgChartKind } from "@/lib/portal/org-chart";

export function useOrgChartMemberSearch(
  accountKey: readonly unknown[],
  kind: OrgChartKind,
  division: string,
  search: string,
  enabled: boolean,
) {
  const [debounced, setDebounced] = useState("");
  const term = search.trim();
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(term), 200);
    return () => window.clearTimeout(timer);
  }, [term]);
  const settled = term === debounced;
  const query = useQuery({
    queryKey: [...accountKey, "member-search", kind, division, debounced],
    enabled: enabled && settled,
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase
        .rpc("search_org_chart_members", { _kind: kind, _division: division, _query: debounced })
        .abortSignal(signal);
      if (error) throw error;
      return data;
    },
  });
  return {
    members: settled ? (query.data ?? []) : [],
    searching: enabled && (!settled || query.isPending),
    failed: settled && query.isError,
  };
}
