import type { ReactElement } from "react";
import { createFileRoute, getRouteApi, notFound } from "@tanstack/react-router";
import { AnomalyDetailPage } from "@/components/AnomalyDetailPage";
import { getRunFn } from "@/server/functions/getRunFn";

const anomalyRouteApi = getRouteApi("/runs_/$runId/anomalies/$anomalyId");

const RunAnomalyRoute = (): ReactElement => {
  const { anomalyId, run } = anomalyRouteApi.useLoaderData();

  return (
    <AnomalyDetailPage
      key={`${run.id}:${anomalyId}`}
      anomalyId={anomalyId}
      initialRun={run}
    />
  );
};

export const Route = createFileRoute("/runs_/$runId/anomalies/$anomalyId")({
  component: RunAnomalyRoute,
  loader: async ({ params }) => {
    const run = await getRunFn({ data: { runId: params.runId } });

    if (run?.anomalies.some((item) => item.id === params.anomalyId) !== true) {
      // eslint-disable-next-line @typescript-eslint/only-throw-error -- TanStack notFound()
      throw notFound();
    }

    return { anomalyId: params.anomalyId, run };
  },
});
