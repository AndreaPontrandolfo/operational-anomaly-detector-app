export interface SampleDatasetMeta {
  description: string;
  fileName: string;
  id: "clean_baseline" | "incident_burst" | "corrupted_feed";
  label: string;
}

const sampleDatasets: readonly SampleDatasetMeta[] = [
  {
    description:
      "Normal multi-account payment traffic that produces 0 anomalies under default thresholds.",
    fileName: "clean_baseline.csv",
    id: "clean_baseline",
    label: "Clean Baseline",
  },
  {
    description:
      "Incident scenario containing clear examples of all 4 detection rules.",
    fileName: "incident_burst.csv",
    id: "incident_burst",
    label: "Incident Burst",
  },
  {
    description:
      "Valid transactions and anomalies mixed with malformed rows that are quarantined.",
    fileName: "corrupted_feed.csv",
    id: "corrupted_feed",
    label: "Corrupted Feed",
  },
];

export { sampleDatasets as SAMPLE_DATASETS };
