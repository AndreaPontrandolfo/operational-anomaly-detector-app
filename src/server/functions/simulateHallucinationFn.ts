import * as z from "zod";
import { createServerFn } from "@tanstack/react-start";
import { getDefaultAnomalyService } from "@/server/getDefaultAnomalyService";

const inputSchema = z.strictObject({
  runId: z.uuid(),
});

export const simulateHallucinationFn = createServerFn({ method: "POST" })
  .validator(inputSchema)
  .handler(async ({ data }) =>
    getDefaultAnomalyService().simulateHallucination(data.runId),
  );
