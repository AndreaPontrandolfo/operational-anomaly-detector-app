import type { ReactElement } from "react";
import { Button, Menu } from "@mantine/core";
import { IconDownload } from "@tabler/icons-react";
import { ReportDownloadMenuItems } from "@/components/ReportDownloadMenuItems";
import type { AnalysisRun } from "@/engine/schemas";
import { useReportDownload } from "@/hooks/useReportDownload";

interface ExportReportButtonProps {
  run: AnalysisRun;
}

export const ExportReportButton = ({
  run,
}: ExportReportButtonProps): ReactElement => {
  const reports = useReportDownload({
    name: run.name,
    resolveRun: () => run,
  });

  return (
    <Menu position="bottom-start" width={220}>
      <Menu.Target>
        <Button
          aria-label="Export Report"
          leftSection={<IconDownload size={16} />}
          mb="lg"
          variant="light"
        >
          Export Report
        </Button>
      </Menu.Target>
      <Menu.Dropdown>
        <ReportDownloadMenuItems
          json={reports.json}
          markdown={reports.markdown}
        />
      </Menu.Dropdown>
    </Menu>
  );
};
