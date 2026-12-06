import * as z from "zod";
import { createServerFn } from "@tanstack/react-start";
import { getDefaultAnomalyService } from "@/server/getDefaultAnomalyService";

const inputSchema = z.strictObject({
  sampleId: z.enum(["clean_baseline", "incident_burst", "corrupted_feed"]),
});

export const analyzeSampleFn = createServerFn({ method: "POST" })
  .validator(inputSchema)
  .handler(async ({ data }) =>
    getDefaultAnomalyService().analyzeSample(data.sampleId),
  );
