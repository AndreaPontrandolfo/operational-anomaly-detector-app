import { useMemo } from "react";
import { buildJsonReport } from "@/engine/buildJsonReport";
import { buildMarkdownReport } from "@/engine/buildMarkdownReport";
import type { AnalysisRun } from "@/engine/schemas";
import { reportFileBase } from "@/utils/reportFileBase";

export interface ReportDownloadTarget {
  data: () => Promise<string>;
  fileName: string;
  mimeType: string;
  onError?: (error: unknown) => void;
}

interface UseReportDownloadInput {
  name: string;
  onError?: (error: unknown) => void;
  resolveRun: () => AnalysisRun | Promise<AnalysisRun>;
}

export const useReportDownload = ({
  name,
  onError,
  resolveRun,
}: UseReportDownloadInput): {
  json: ReportDownloadTarget;
  markdown: ReportDownloadTarget;
} => {
  return useMemo(() => {
    const fileBase = reportFileBase(name);

    const target = (
      build: (run: AnalysisRun) => string,
      fileName: string,
      mimeType: string,
    ): ReportDownloadTarget => {
      const download: ReportDownloadTarget = {
        data: async () => build(await resolveRun()),
        fileName,
        mimeType,
      };

      if (onError !== undefined) {
        download.onError = onError;
      }

      return download;
    };

    return {
      json: target(buildJsonReport, `${fileBase}.json`, "application/json"),
      markdown: target(buildMarkdownReport, `${fileBase}.md`, "text/markdown"),
    };
  }, [name, onError, resolveRun]);
};
