import { createServerFn } from "@tanstack/react-start";
import { getDefaultAnomalyService } from "@/server/getDefaultAnomalyService";

export const getAppBootstrapFn = createServerFn({ method: "GET" }).handler(
  async () => getDefaultAnomalyService().getBootstrap(),
);
