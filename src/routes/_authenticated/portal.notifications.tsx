import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/_authenticated/portal/notifications")({
  beforeLoad: () => {
    throw redirect({ to: "/portal", hash: "notifications", replace: true });
  },
});
