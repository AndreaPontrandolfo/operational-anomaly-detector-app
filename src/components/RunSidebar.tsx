import type { ReactElement } from "react";
import {
  ActionIcon,
  AppShell,
  Badge,
  Box,
  Group,
  NavLink,
  ScrollArea,
  Stack,
  Text,
  ThemeIcon,
} from "@mantine/core";
import {
  IconAdjustmentsHorizontal,
  IconCpu,
  IconFilePlus,
  IconHistory,
  IconLayoutDashboard,
  IconSparkles,
  IconTrash,
} from "@tabler/icons-react";
import type { RunSummary, SynthesisAudit } from "@/engine/schemas";

type WorkspaceView = "new" | "overview" | "thresholds";

interface RunSidebarProps {
  activeRunAnomalyCount: number | null;
  activeRunId: string | null;
  activeView: WorkspaceView;
  aiMode: SynthesisAudit["mode"] | null;
  busy: boolean;
  onDeleteRun: (runId: string) => void;
  onSelectRun: (runId: string) => void;
  onSelectView: (view: WorkspaceView) => void;
  pendingDeleteId: string | null;
  runs: readonly RunSummary[];
}

const aiFooterMeta = {
  demo: {
    color: "blue",
    icon: IconCpu,
    label: "Demo Mode",
    subtitle: "Offline deterministic synthesis",
  },
  fallback: {
    color: "orange",
    icon: IconCpu,
    label: "Fallback Active",
    subtitle: "Deterministic backup used",
  },
  gemini: {
    color: "teal",
    icon: IconSparkles,
    label: "Gemini Live",
    subtitle: "Structured JSON + verifier",
  },
} as const satisfies Record<
  SynthesisAudit["mode"],
  {
    color: string;
    icon: typeof IconCpu;
    label: string;
    subtitle: string;
  }
>;

const formatTimestamp = (iso: string): string => {
  const date = new Date(iso);

  if (Number.isNaN(date.getTime())) {
    return iso;
  }

  return date.toLocaleString(undefined, {
    dateStyle: "short",
    timeStyle: "short",
  });
};

const sectionHeading = (label: string): ReactElement => {
  return (
    <Text c="dimmed" fw={700} mb={4} px="xs" size="xs" tt="uppercase">
      {label}
    </Text>
  );
};

export const RunSidebar = ({
  activeRunAnomalyCount,
  activeRunId,
  activeView,
  aiMode,
  busy,
  onDeleteRun,
  onSelectRun,
  onSelectView,
  pendingDeleteId,
  runs,
}: RunSidebarProps): ReactElement => {
  const footerMeta = aiMode === null ? null : aiFooterMeta[aiMode];
  const FooterIcon = footerMeta?.icon ?? IconCpu;

  return (
    <>
      <AppShell.Section grow component={ScrollArea} p="sm" type="auto">
        <Stack gap="md">
          <Box>
            {sectionHeading("Workspace")}
            <NavLink
              active={activeView === "overview"}
              label="Overview"
              leftSection={<IconLayoutDashboard size={18} stroke={1.7} />}
              rightSection={
                activeRunAnomalyCount === null ? null : (
                  <Badge
                    color={activeRunAnomalyCount > 0 ? "red" : "teal"}
                    size="xs"
                    variant="light"
                  >
                    {activeRunAnomalyCount}
                  </Badge>
                )
              }
              onClick={() => {
                onSelectView("overview");
              }}
            />
            <NavLink
              active={activeView === "new"}
              label="New Analysis"
              leftSection={<IconFilePlus size={18} stroke={1.7} />}
              onClick={() => {
                onSelectView("new");
              }}
            />
            <NavLink
              active={activeView === "thresholds"}
              disabled={activeRunId === null}
              label="Rule Thresholds"
              leftSection={<IconAdjustmentsHorizontal size={18} stroke={1.7} />}
              onClick={() => {
                onSelectView("thresholds");
              }}
            />
          </Box>

          <Box>
            {sectionHeading("History")}
            <NavLink
              defaultOpened
              childrenOffset={16}
              label="Recent Runs"
              leftSection={<IconHistory size={18} stroke={1.7} />}
              rightSection={
                runs.length > 0 ? (
                  <Badge color="gray" size="xs" variant="light">
                    {runs.length}
                  </Badge>
                ) : null
              }
            >
              <Box
                pl="xs"
                style={{
                  borderLeft: "1px solid var(--mantine-color-default-border)",
                }}
              >
                {runs.length === 0 ? (
                  <Text c="dimmed" px="xs" py={6} size="xs">
                    No saved runs yet
                  </Text>
                ) : (
                  runs.map((run) => {
                    const isActive =
                      run.id === activeRunId && activeView === "overview";

                    return (
                      <Group key={run.id} gap={4} wrap="nowrap">
                        <NavLink
                          active={isActive}
                          description={formatTimestamp(run.createdAt)}
                          label={run.name}
                          style={{ flex: 1, minWidth: 0 }}
                          rightSection={
                            <Badge
                              color={run.anomalyCount > 0 ? "red" : "teal"}
                              size="xs"
                              variant="light"
                            >
                              {run.anomalyCount}
                            </Badge>
                          }
                          onClick={() => {
                            onSelectRun(run.id);
                          }}
                        />
                        <ActionIcon
                          aria-label={`Delete ${run.name}`}
                          color="gray"
                          disabled={busy && pendingDeleteId !== run.id}
                          loading={pendingDeleteId === run.id}
                          size="sm"
                          variant="subtle"
                          onClick={() => {
                            onDeleteRun(run.id);
                          }}
                        >
                          <IconTrash size={14} />
                        </ActionIcon>
                      </Group>
                    );
                  })
                )}
              </Box>
            </NavLink>
          </Box>
        </Stack>
      </AppShell.Section>

      {footerMeta === null ? null : (
        <AppShell.Section
          p="sm"
          style={{
            borderTop: "1px solid var(--mantine-color-default-border)",
          }}
        >
          <Group gap="sm" wrap="nowrap">
            <ThemeIcon
              color={footerMeta.color}
              radius="md"
              size="md"
              variant="light"
            >
              <FooterIcon size={16} />
            </ThemeIcon>
            <Stack gap={0} style={{ minWidth: 0 }}>
              <Text fw={600} lineClamp={1} size="xs">
                {footerMeta.label}
              </Text>
              <Text c="dimmed" lineClamp={1} size="xs">
                {footerMeta.subtitle}
              </Text>
            </Stack>
          </Group>
        </AppShell.Section>
      )}
    </>
  );
};
