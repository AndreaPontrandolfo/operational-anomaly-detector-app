import { createServerFn } from "@tanstack/react-start";
import { RuleThresholdsSchema } from "@/engine/schemas";
import { getDefaultAnomalyService } from "@/server/getDefaultAnomalyService";

export const updateSettingsFn = createServerFn({ method: "POST" })
  .validator(RuleThresholdsSchema)
  .handler(async ({ data }) => getDefaultAnomalyService().updateSettings(data));
