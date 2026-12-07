import { createServerFn } from "@tanstack/react-start";
import { getDefaultAnomalyService } from "@/server/getDefaultAnomalyService";

export const getSettingsFn = createServerFn({ method: "GET" }).handler(
  async () => getDefaultAnomalyService().getSettings(),
);
