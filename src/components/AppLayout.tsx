import type { ReactElement, ReactNode } from "react";
import {
  AppShell,
  Badge,
  Burger,
  Button,
  DownloadTrigger,
  Group,
  Menu,
  ScrollArea,
  Text,
} from "@mantine/core";
import { IconDownload } from "@tabler/icons-react";
import { buildJsonReport } from "@/engine/buildJsonReport";
import { buildMarkdownReport } from "@/engine/buildMarkdownReport";
import type { AnalysisRun, SynthesisAudit } from "@/engine/schemas";

interface AppLayoutProps {
  children: ReactNode;
  configuredAiMode: SynthesisAudit["mode"] | null;
  navbar: ReactNode;
  navbarOpened: boolean;
  onNavbarToggle: () => void;
  run: AnalysisRun | null;
}

const aiModeLabels = {
  demo: "Demo Mode",
  fallback: "Fallback Used",
  gemini: "Gemini Live",
} as const satisfies Record<SynthesisAudit["mode"], string>;

const aiModeColors = {
  demo: "blue",
  fallback: "orange",
  gemini: "teal",
} as const satisfies Record<SynthesisAudit["mode"], string>;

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

const sourceLabel = (source: AnalysisRun["source"]): string => {
  if (source === "sample") {
    return "Sample";
  }

  return "Upload";
};

export const AppLayout = ({
  children,
  configuredAiMode,
  navbar,
  navbarOpened,
  onNavbarToggle,
  run,
}: AppLayoutProps): ReactElement => {
  const aiMode = run?.synthesis.audit.mode ?? configuredAiMode;
  const fileBase = run === null ? "anomaly-report" : reportFileBase(run.name);

  return (
    <AppShell
      header={{ height: 60 }}
      padding="md"
      navbar={{
        breakpoint: "md",
        collapsed: { mobile: !navbarOpened },
        width: 290,
      }}
    >
      <AppShell.Header>
        <Group
          h="100%"
          justify="space-between"
          px="md"
          wrap="nowrap"
          style={{ overflow: "hidden" }}
        >
          <Group
            gap="sm"
            wrap="nowrap"
            style={{ flex: "1 1 auto", minWidth: 0 }}
          >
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
          <Group gap="xs" wrap="nowrap" style={{ flexShrink: 0 }}>
            {run === null ? null : (
              <Text
                c="dimmed"
                lineClamp={1}
                maw={180}
                size="sm"
                title={run.name}
                visibleFrom="sm"
              >
                {run.name}
              </Text>
            )}
            {run === null ? null : (
              <Badge
                color={run.source === "sample" ? "teal" : "gray"}
                variant="light"
                visibleFrom="sm"
              >
                {sourceLabel(run.source)}
              </Badge>
            )}
            {aiMode === null ? null : (
              <Badge
                color={aiModeColors[aiMode]}
                variant="light"
                visibleFrom="xs"
              >
                {aiModeLabels[aiMode]}
              </Badge>
            )}
            {run === null ? null : (
              <Menu position="bottom-end" width={220}>
                <Menu.Target>
                  <Button
                    aria-label="Export Report"
                    leftSection={<IconDownload size={16} />}
                    size="compact-sm"
                    style={{ flexShrink: 0 }}
                    variant="light"
                  >
                    <Text inherit component="span" visibleFrom="xs">
                      Export Report
                    </Text>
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
            )}
          </Group>
        </Group>
      </AppShell.Header>
      <AppShell.Navbar p="md">
        <ScrollArea offsetScrollbars h="100%" type="auto">
          {navbar}
        </ScrollArea>
      </AppShell.Navbar>
      <AppShell.Main>{children}</AppShell.Main>
    </AppShell>
  );
};
