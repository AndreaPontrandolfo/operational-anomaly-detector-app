import type { ReactElement } from "react";
import { AppShell, NavLink, ScrollArea, Stack } from "@mantine/core";
import { IconFilePlus, IconHistory } from "@tabler/icons-react";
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

  const handleNavigate = (): void => {
    onNavigate?.();
  };

  return (
    <AppShell.Section grow component={ScrollArea} p="sm" type="auto">
      <Stack gap="xs">
        <NavLink
          active={isNewAnalysisActive}
          component={Link}
          label="New Analysis"
          leftSection={<IconFilePlus size={18} stroke={1.7} />}
          to="/"
          onClick={handleNavigate}
        />
        <NavLink
          active={isHistoryActive}
          component={Link}
          label="History"
          leftSection={<IconHistory size={18} stroke={1.7} />}
          to="/history"
          onClick={handleNavigate}
        />
      </Stack>
    </AppShell.Section>
  );
};
