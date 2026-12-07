import type { ReactElement } from "react";
import {
  Button,
  Card,
  Divider,
  Group,
  SimpleGrid,
  Stack,
  Text,
  ThemeIcon,
  Title,
} from "@mantine/core";
import { Dropzone } from "@mantine/dropzone";
import {
  IconAlertTriangle,
  IconBolt,
  IconCircleCheck,
  IconUpload,
} from "@tabler/icons-react";
import { CSV_LIMITS } from "@/engine/schemas";

type SampleId = "clean_baseline" | "corrupted_feed" | "incident_burst";

interface SampleChoice {
  description: string;
  id: SampleId;
  label: string;
}

interface NewAnalysisPanelProps {
  busy: boolean;
  onLoadSample: (sampleId: SampleId) => void;
  onRejectUpload: (message: string) => void;
  onUploadCsv: (fileName: string, text: string) => void;
  pendingSampleId: SampleId | null;
  samples: readonly SampleChoice[];
  uploadLoading: boolean;
}

interface RejectionErrorItem {
  code: string;
  message: string;
}

interface RejectionItem {
  errors: readonly RejectionErrorItem[];
}

const rejectionMessage = (rejections: readonly RejectionItem[]): string => {
  const error = rejections[0]?.errors[0];

  if (error === undefined) {
    return "That file was rejected. Upload a CSV file up to 5 MB.";
  }

  if (error.code === "file-too-large") {
    return "CSV file exceeds 5 MB.";
  }

  if (error.code === "file-invalid-type") {
    return "Only CSV files can be uploaded.";
  }

  return error.message;
};

const sampleVisuals = {
  clean_baseline: {
    color: "teal",
    icon: IconCircleCheck,
  },
  corrupted_feed: {
    color: "orange",
    icon: IconAlertTriangle,
  },
  incident_burst: {
    color: "red",
    icon: IconBolt,
  },
} as const satisfies Record<
  SampleId,
  {
    color: string;
    icon: typeof IconBolt;
  }
>;

export const NewAnalysisPanel = ({
  busy,
  onLoadSample,
  onRejectUpload,
  onUploadCsv,
  pendingSampleId,
  samples,
  uploadLoading,
}: NewAnalysisPanelProps): ReactElement => {
  return (
    <Stack gap="lg">
      <Stack gap={4}>
        <Title order={2} size="h3">
          New Analysis
        </Title>
        <Text c="dimmed" size="sm">
          Upload a payment transactions CSV or start from one of the bundled
          synthetic datasets.
        </Text>
      </Stack>

      <Dropzone
        disabled={busy}
        loading={uploadLoading}
        maxFiles={1}
        maxSize={CSV_LIMITS.maxBytes}
        multiple={false}
        accept={{
          "application/vnd.ms-excel": [".csv"],
          "text/csv": [".csv"],
          "text/plain": [".csv"],
        }}
        onDrop={(files) => {
          const file = files[0];

          if (file === undefined) {
            return;
          }

          file.text().then(
            (text) => {
              onUploadCsv(file.name, text);
            },
            () => {
              onRejectUpload("The CSV file could not be read.");
            },
          );
        }}
        onReject={(rejections) => {
          onRejectUpload(rejectionMessage(rejections));
        }}
      >
        <Stack
          align="center"
          gap="xs"
          py="xl"
          style={{ pointerEvents: "none" }}
        >
          <ThemeIcon color="blue" radius="xl" size="xl" variant="light">
            <IconUpload size={22} />
          </ThemeIcon>
          <Text fw={600} size="md" ta="center">
            Drop a CSV file here or click to browse
          </Text>
          <Text c="dimmed" size="xs" ta="center">
            Required columns: event_id, timestamp, account_id, amount, currency,
            status (max 5 MB / 20,000 rows)
          </Text>
        </Stack>
      </Dropzone>

      <Divider
        label="Or load a bundled sample dataset"
        labelPosition="center"
      />

      <SimpleGrid cols={{ base: 1, md: 3 }} spacing="md">
        {samples.map((sample) => {
          const visual = sampleVisuals[sample.id];
          const IconComponent = visual.icon;

          return (
            <Card withBorder key={sample.id} padding="lg" radius="md">
              <Stack gap="md" h="100%" justify="space-between">
                <Stack gap="xs">
                  <Group gap="sm" wrap="nowrap">
                    <ThemeIcon
                      color={visual.color}
                      radius="md"
                      size="lg"
                      variant="light"
                    >
                      <IconComponent size={18} />
                    </ThemeIcon>
                    <Text fw={600} size="sm">
                      {sample.label}
                    </Text>
                  </Group>
                  <Text c="dimmed" size="sm">
                    {sample.description}
                  </Text>
                </Stack>
                <Button
                  fullWidth
                  disabled={busy && pendingSampleId !== sample.id}
                  loading={pendingSampleId === sample.id}
                  variant="light"
                  onClick={() => {
                    onLoadSample(sample.id);
                  }}
                >
                  Run analysis
                </Button>
              </Stack>
            </Card>
          );
        })}
      </SimpleGrid>
    </Stack>
  );
};
