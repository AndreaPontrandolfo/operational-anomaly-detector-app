import type { ReactElement, ReactNode } from "react";
import { AppShell, Burger, Group, Text } from "@mantine/core";
import { ExportReportButton } from "@/components/ExportReportButton";
import { WorkspaceBreadcrumbs } from "@/components/WorkspaceBreadcrumbs";
import type { AnalysisRun } from "@/engine/schemas";

interface AppLayoutProps {
  children: ReactNode;
  navbar: ReactNode;
  navbarOpened: boolean;
  onNavbarToggle: () => void;
  run: AnalysisRun | null;
}

export const AppLayout = ({
  children,
  navbar,
  navbarOpened,
  onNavbarToggle,
  run,
}: AppLayoutProps): ReactElement => {
  return (
    <AppShell
      header={{ height: 60 }}
      padding="md"
      navbar={{
        breakpoint: "md",
        collapsed: { mobile: !navbarOpened },
        width: 260,
      }}
    >
      <AppShell.Header>
        <Group h="100%" px="md" wrap="nowrap" style={{ overflow: "hidden" }}>
          <Burger
            aria-label={navbarOpened ? "Close navigation" : "Open navigation"}
            hiddenFrom="md"
            opened={navbarOpened}
            size="sm"
            onClick={onNavbarToggle}
          />
          <Text
            component="h1"
            fw={700}
            lineClamp={1}
            my={0}
            size="sm"
            style={{ minWidth: 0 }}
          >
            Operational Anomaly Assistant
          </Text>
        </Group>
      </AppShell.Header>
      <AppShell.Navbar>{navbar}</AppShell.Navbar>
      <AppShell.Main>
        <WorkspaceBreadcrumbs />
        {run === null ? null : <ExportReportButton run={run} />}
        {children}
      </AppShell.Main>
    </AppShell>
  );
};
