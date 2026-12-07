import type { ReactElement } from "react";
import { Tabs } from "@mantine/core";
import { IconAdjustmentsHorizontal, IconLayoutDashboard } from "@tabler/icons-react";
import { Link, useRouterState } from "@tanstack/react-router";

interface RunPageTabsProps {
  runId: string;
}

export const RunPageTabs = ({ runId }: RunPageTabsProps): ReactElement => {
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  const thresholdsPath = `/runs/${runId}/thresholds`;
  const activeTab = pathname.startsWith(thresholdsPath)
    ? "thresholds"
    : "overview";
  const overviewPath = `/runs/${runId}`;

  return (
    <Tabs mb="md" value={activeTab}>
      <Tabs.List>
        <Tabs.Tab
          leftSection={<IconLayoutDashboard size={16} stroke={1.7} />}
          value="overview"
          renderRoot={(props) => (
            <Link {...props} to={overviewPath} />
          )}
        >
          Overview
        </Tabs.Tab>
        <Tabs.Tab
          leftSection={<IconAdjustmentsHorizontal size={16} stroke={1.7} />}
          value="thresholds"
          renderRoot={(props) => (
            <Link {...props} to={thresholdsPath} />
          )}
        >
          Rule Thresholds
        </Tabs.Tab>
      </Tabs.List>
    </Tabs>
  );
};