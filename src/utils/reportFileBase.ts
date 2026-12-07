export const reportFileBase = (name: string): string => {
  const cleaned = name
    .trim()
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replaceAll(/^-+|-+$/g, "");

  if (cleaned.length === 0) {
    return "anomaly-report";
  }

  return cleaned.slice(0, 80);
};
