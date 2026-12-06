import * as z from "zod";
import { createServerFn } from "@tanstack/react-start";
import { getDefaultAnomalyService } from "@/server/getDefaultAnomalyService";

const inputSchema = z.strictObject({
  runId: z.uuid(),
});

export const deleteRunFn = createServerFn({ method: "POST" })
  .validator(inputSchema)
  .handler(async ({ data }) =>
    getDefaultAnomalyService().deleteRun(data.runId),
  );
