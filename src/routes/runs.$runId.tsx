import type { ReactElement } from "react";
import { createFileRoute, getRouteApi, notFound } from "@tanstack/react-router";
import { RunDetail } from "@/components/RunDetail";
import { getRunFn } from "@/server/functions/getRunFn";

const runRouteApi = getRouteApi("/runs/$runId");

const RunRoute = (): ReactElement => {
  const initialRun = runRouteApi.useLoaderData();

  return <RunDetail key={initialRun.id} initialRun={initialRun} />;
};

export const Route = createFileRoute("/runs/$runId")({
  component: RunRoute,
  loader: async ({ params }) => {
    const run = await getRunFn({ data: { runId: params.runId } });

    if (run === null) {
      // eslint-disable-next-line @typescript-eslint/only-throw-error -- TanStack notFound()
      throw notFound();
    }

    return run;
  },
});
