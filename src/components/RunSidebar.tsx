import type { ReactElement } from "react";
import { AppShell, NavLink, ScrollArea, Stack } from "@mantine/core";
import { IconFilePlus, IconHistory, IconSettings } from "@tabler/icons-react";
import { Link, useRouterState } from "@tanstack/react-router";

interface RunSidebarProps {
  onNavigate?: () => void;
}

export const RunSidebar = ({ onNavigate }: RunSidebarProps): ReactElement => {
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  const isNewAnalysisActive = pathname === "/";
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
          bdrs="md"
          active={isNewAnalysisActive}
          component={Link}
          label="New Analysis"
          leftSection={<IconFilePlus size={18} stroke={1.7} />}
          to="/"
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
