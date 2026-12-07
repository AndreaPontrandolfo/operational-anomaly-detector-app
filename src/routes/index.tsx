import type { ReactElement } from "react";
import { createFileRoute, getRouteApi } from "@tanstack/react-router";
import { OverviewDashboard } from "@/components/OverviewDashboard";
import { WorkspaceLayout } from "@/components/WorkspaceLayout";
import { getOverviewFn } from "@/server/functions/getOverviewFn";

const overviewRouteApi = getRouteApi("/");

const OverviewRoutePage = (): ReactElement => {
  const overview = overviewRouteApi.useLoaderData();

  return (
    <WorkspaceLayout run={null}>
      <OverviewDashboard overview={overview} />
    </WorkspaceLayout>
  );
};

export const Route = createFileRoute("/")({
  component: OverviewRoutePage,
  loader: async () => getOverviewFn(),
});
