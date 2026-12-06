import * as z from "zod";
import { createServerFn } from "@tanstack/react-start";
import { RuleThresholdsSchema } from "@/engine/schemas";
import { getDefaultAnomalyService } from "@/server/getDefaultAnomalyService";

const inputSchema = z.strictObject({
  runId: z.uuid(),
  thresholds: RuleThresholdsSchema,
});

export const rerunThresholdsFn = createServerFn({ method: "POST" })
  .validator(inputSchema)
  .handler(async ({ data }) =>
    getDefaultAnomalyService().rerunThresholds(data),
  );
