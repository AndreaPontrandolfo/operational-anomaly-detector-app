import * as z from "zod";
import { createServerFn } from "@tanstack/react-start";
import { getDefaultAnomalyService } from "@/server/getDefaultAnomalyService";

const inputSchema = z.strictObject({
  // Keep the uploaded payload verbatim; trim would change CSV bytes before parsing.
  // eslint-disable-next-line zod/prefer-string-schema-with-trim
  csvText: z.string(),
  fileName: z.string().trim().min(1),
});

export const analyzeCsvFn = createServerFn({ method: "POST" })
  .validator(inputSchema)
  .handler(async ({ data }) => getDefaultAnomalyService().analyzeCsv(data));
