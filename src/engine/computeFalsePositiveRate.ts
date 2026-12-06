import type { Anomaly, TriageEntry } from "./schemas";

export const computeFalsePositiveRate = (
  triage: Record<string, TriageEntry>,
  anomalies: readonly Anomaly[],
): number | null => {
  let confirmed = 0;
  let falsePositives = 0;

  for (const anomaly of anomalies) {
    const status = triage[anomaly.id]?.status;

    if (status === "confirmed") {
      confirmed = confirmed + 1;
    }

    if (status === "false_positive") {
      falsePositives = falsePositives + 1;
    }
  }

  const labeled = confirmed + falsePositives;

  if (labeled === 0) {
    return null;
  }

  return falsePositives / labeled;
};
