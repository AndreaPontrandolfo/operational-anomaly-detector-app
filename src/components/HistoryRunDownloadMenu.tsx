import type { ReactElement } from "react";
import { ActionIcon, Menu } from "@mantine/core";
import { IconDownload } from "@tabler/icons-react";
import { ReportDownloadMenuItems } from "@/components/ReportDownloadMenuItems";
import type { RunSummary } from "@/engine/schemas";
import { useReportDownload } from "@/hooks/useReportDownload";
import { getRunFn } from "@/server/functions/getRunFn";
import { formatWorkspaceActionError } from "@/utils/formatWorkspaceActionError";

interface HistoryRunDownloadMenuProps {
  onError: (message: string) => void;
  run: RunSummary;
}

export const HistoryRunDownloadMenu = ({
  onError,
  run,
}: HistoryRunDownloadMenuProps): ReactElement => {
  const reports = useReportDownload({
    name: run.name,
    onError: (error: unknown) => {
      onError(formatWorkspaceActionError(error));
    },
    resolveRun: async () => {
      const loaded = await getRunFn({ data: { runId: run.id } });

      if (loaded === null) {
        throw new Error("That saved run could not be opened.");
      }

      return loaded;
    },
  });

  return (
    <Menu position="bottom-end" width={220}>
      <Menu.Target>
        <ActionIcon
          aria-label={`Download report for ${run.name}`}
          color="gray"
          variant="subtle"
        >
          <IconDownload size={16} />
        </ActionIcon>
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
