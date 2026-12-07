import type { ReactElement } from "react";
import { DownloadTrigger, Menu } from "@mantine/core";
import type { ReportDownloadTarget } from "@/hooks/useReportDownload";

interface ReportDownloadMenuItemsProps {
  json: ReportDownloadTarget;
  markdown: ReportDownloadTarget;
}

export const ReportDownloadMenuItems = ({
  json,
  markdown,
}: ReportDownloadMenuItemsProps): ReactElement => {
  return (
    <>
      <DownloadTrigger {...markdown}>
        {({ download, loading }) => {
          return (
            <Menu.Item disabled={loading} onClick={download}>
              Markdown (.md)
            </Menu.Item>
          );
        }}
      </DownloadTrigger>
      <DownloadTrigger {...json}>
        {({ download, loading }) => {
          return (
            <Menu.Item disabled={loading} onClick={download}>
              Audited JSON (.json)
            </Menu.Item>
          );
        }}
      </DownloadTrigger>
    </>
  );
};
