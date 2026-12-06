import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { SAMPLE_DATASETS, type SampleDatasetMeta } from "./sampleDatasets";

const samplesDirectory = join(process.cwd(), "samples");

export const loadSampleCsv = async (
  sampleId: SampleDatasetMeta["id"],
): Promise<{ csvText: string; fileName: string }> => {
  const dataset = SAMPLE_DATASETS.find((item) => item.id === sampleId);

  if (dataset === undefined) {
    throw new Error(`Unknown sample dataset "${sampleId}".`);
  }

  const csvText = await readFile(
    join(samplesDirectory, dataset.fileName),
    "utf8",
  );

  return {
    csvText,
    fileName: dataset.fileName,
  };
};
