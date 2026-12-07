import type { ReactElement, ReactNode } from "react";
import { useDisclosure } from "@mantine/hooks";
import { AppLayout } from "@/components/AppLayout";
import { RunSidebar } from "@/components/RunSidebar";
import type { AnalysisRun } from "@/engine/schemas";

interface WorkspaceLayoutProps {
  children: ReactNode;
  run: AnalysisRun | null;
}

export const WorkspaceLayout = ({
  children,
  run,
}: WorkspaceLayoutProps): ReactElement => {
  const [isNavbarOpen, { close: closeNavbar, toggle: toggleNavbar }] =
    useDisclosure(false);

  return (
    <AppLayout
      navbarOpened={isNavbarOpen}
      run={run}
      navbar={
        <RunSidebar
          onNavigate={() => {
            closeNavbar();
          }}
        />
      }
      onNavbarToggle={toggleNavbar}
    >
      {children}
    </AppLayout>
  );
};
