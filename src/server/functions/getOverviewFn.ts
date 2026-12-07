import { createServerFn } from "@tanstack/react-start";
import { getDefaultAnomalyService } from "@/server/getDefaultAnomalyService";

export const getOverviewFn = createServerFn({ method: "GET" }).handler(
  async () => getDefaultAnomalyService().getHistoricOverview(),
);
