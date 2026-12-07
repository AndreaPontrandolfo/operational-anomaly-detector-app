import type { ReactElement } from "react";
import { Button, DownloadTrigger, Menu } from "@mantine/core";
import { IconDownload } from "@tabler/icons-react";
import { buildJsonReport } from "@/engine/buildJsonReport";
import { buildMarkdownReport } from "@/engine/buildMarkdownReport";
import type { AnalysisRun } from "@/engine/schemas";

interface ExportReportButtonProps {
  run: AnalysisRun;
}

const reportFileBase = (name: string): string => {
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

export const ExportReportButton = ({
  run,
}: ExportReportButtonProps): ReactElement => {
  const fileBase = reportFileBase(run.name);

  return (
    <Menu position="bottom-start" width={220}>
      <Menu.Target>
        <Button
          aria-label="Export Report"
          leftSection={<IconDownload size={16} />}
          mb="lg"
          size="compact-sm"
          variant="light"
        >
          Export Report
        </Button>
      </Menu.Target>
      <Menu.Dropdown>
        <DownloadTrigger
          data={() => buildMarkdownReport(run)}
          fileName={`${fileBase}.md`}
          mimeType="text/markdown"
        >
          {({ download, loading }) => {
            return (
              <Menu.Item disabled={loading} onClick={download}>
                Markdown (.md)
              </Menu.Item>
            );
          }}
        </DownloadTrigger>
        <DownloadTrigger
          data={() => buildJsonReport(run)}
          fileName={`${fileBase}.json`}
          mimeType="application/json"
        >
          {({ download, loading }) => {
            return (
              <Menu.Item disabled={loading} onClick={download}>
                Audited JSON (.json)
              </Menu.Item>
            );
          }}
        </DownloadTrigger>
      </Menu.Dropdown>
    </Menu>
  );
};
