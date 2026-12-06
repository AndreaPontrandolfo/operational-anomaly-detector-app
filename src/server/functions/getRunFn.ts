import * as z from "zod";
import { createServerFn } from "@tanstack/react-start";
import { getDefaultAnomalyService } from "@/server/getDefaultAnomalyService";

const inputSchema = z.strictObject({
  runId: z.uuid(),
});

export const getRunFn = createServerFn({ method: "GET" })
  .validator(inputSchema)
  .handler(async ({ data }) => getDefaultAnomalyService().getRun(data.runId));
