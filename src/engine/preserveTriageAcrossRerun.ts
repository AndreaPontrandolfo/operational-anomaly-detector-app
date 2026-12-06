import type { Anomaly, TriageEntry } from "./schemas";

export const preserveTriageAcrossRerun = (
  previousTriage: Record<string, TriageEntry>,
  previousAnomalies: readonly Anomaly[],
  nextAnomalies: readonly Anomaly[],
): Record<string, TriageEntry> => {
  const triageByFingerprint = new Map<string, TriageEntry>();

  for (const anomaly of previousAnomalies) {
    const entry = previousTriage[anomaly.id];

    if (entry !== undefined) {
      triageByFingerprint.set(anomaly.fingerprint, entry);
    }
  }

  const nextTriage: Record<string, TriageEntry> = {};

  for (const anomaly of nextAnomalies) {
    const entry = triageByFingerprint.get(anomaly.fingerprint);

    if (entry !== undefined) {
      nextTriage[anomaly.id] = entry;
    }
  }

  return nextTriage;
};
