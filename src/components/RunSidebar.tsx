import type { ReactElement } from "react";
import { AppShell, NavLink, ScrollArea, Stack } from "@mantine/core";
import {
  IconHistory,
  IconHome,
  IconPlayerPlay,
  IconSettings,
} from "@tabler/icons-react";
import { Link, useRouterState } from "@tanstack/react-router";

interface RunSidebarProps {
  onNavigate?: () => void;
}

export const RunSidebar = ({ onNavigate }: RunSidebarProps): ReactElement => {
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  const isOverviewActive = pathname === "/";
  const isNewAnalysisActive = pathname === "/new-analysis";
  const isHistoryActive =
    pathname === "/history" || pathname.startsWith("/history/");
  const isSettingsActive = pathname === "/settings";

  const handleNavigate = (): void => {
    onNavigate?.();
  };

  return (
    <AppShell.Section grow component={ScrollArea} p="sm" type="auto">
      <Stack gap="xs">
        <NavLink
          active={isOverviewActive}
          bdrs="md"
          component={Link}
          label="Overview"
          leftSection={<IconHome size={18} stroke={1.7} />}
          to="/"
          onClick={handleNavigate}
        />
        <NavLink
          active={isNewAnalysisActive}
          bdrs="md"
          component={Link}
          label="New Analysis"
          leftSection={<IconPlayerPlay size={18} stroke={1.7} />}
          to="/new-analysis"
          onClick={handleNavigate}
        />
        <NavLink
          bdrs="md"
          active={isHistoryActive}
          component={Link}
          label="History"
          leftSection={<IconHistory size={18} stroke={1.7} />}
          to="/history"
          onClick={handleNavigate}
        />
        <NavLink
          bdrs="md"
          active={isSettingsActive}
          component={Link}
          label="Settings"
          leftSection={<IconSettings size={18} stroke={1.7} />}
          to="/settings"
          onClick={handleNavigate}
        />
      </Stack>
    </AppShell.Section>
  );
};
