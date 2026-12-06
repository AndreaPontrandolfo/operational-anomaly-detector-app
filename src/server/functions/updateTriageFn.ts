import * as z from "zod";
import { createServerFn } from "@tanstack/react-start";
import { TriageStatusSchema } from "@/engine/schemas";
import { getDefaultAnomalyService } from "@/server/getDefaultAnomalyService";

const inputSchema = z.strictObject({
  anomalyId: z.string().trim().min(1),
  note: z.string().trim(),
  runId: z.uuid(),
  status: TriageStatusSchema,
});

export const updateTriageFn = createServerFn({ method: "POST" })
  .validator(inputSchema)
  .handler(async ({ data }) => getDefaultAnomalyService().updateTriage(data));
