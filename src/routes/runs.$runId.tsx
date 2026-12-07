import type { ReactElement } from "react";
import { createFileRoute, getRouteApi, notFound } from "@tanstack/react-router";
import { RunWorkspaceScope } from "@/components/RunWorkspaceScope";
import { getRunFn } from "@/server/functions/getRunFn";

const runLayoutRouteApi = getRouteApi("/runs/$runId");

const RunLayoutRoute = (): ReactElement => {
  const initialRun = runLayoutRouteApi.useLoaderData();

  return (
    <RunWorkspaceScope key={initialRun.id} initialRun={initialRun} />
  );
};

export const Route = createFileRoute("/runs/$runId")({
  component: RunLayoutRoute,
  loader: async ({ params }) => {
    const run = await getRunFn({ data: { runId: params.runId } });

    if (run === null) {
      // eslint-disable-next-line @typescript-eslint/only-throw-error -- TanStack notFound()
      throw notFound();
    }

    return run;
  },
});