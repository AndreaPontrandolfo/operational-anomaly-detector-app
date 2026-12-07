import { type ReactElement, useState } from "react";
import { Alert, Stack } from "@mantine/core";
import { createFileRoute, getRouteApi } from "@tanstack/react-router";
import { ThresholdsPanel } from "@/components/ThresholdsPanel";
import { WorkspaceLayout } from "@/components/WorkspaceLayout";
import { DEFAULT_THRESHOLDS, type RuleThresholds } from "@/engine/schemas";
import { getSettingsFn } from "@/server/functions/getSettingsFn";
import { updateSettingsFn } from "@/server/functions/updateSettingsFn";
import { formatWorkspaceActionError } from "@/utils/formatWorkspaceActionError";

const settingsRouteApi = getRouteApi("/settings");

const SettingsRoutePage = (): ReactElement => {
  const loadedThresholds = settingsRouteApi.useLoaderData();
  const [savedThresholds, setSavedThresholds] =
    useState<RuleThresholds>(loadedThresholds);
  const [thresholds, setThresholds] =
    useState<RuleThresholds>(loadedThresholds);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);

  const handleSave = (): void => {
    setIsSaving(true);
    setError(null);
    setSavedMessage(null);
    updateSettingsFn({ data: thresholds })
      .then((stored) => {
        setSavedThresholds(stored);
        setThresholds(stored);
        setSavedMessage(
          "Settings saved. Future analyses will use these rules.",
        );
      })
      .catch((saveError: unknown) => {
        setError(formatWorkspaceActionError(saveError));
      })
      .finally(() => {
        setIsSaving(false);
      });
  };

  return (
    <WorkspaceLayout run={null}>
      <Stack gap="lg">
        {error === null ? null : (
          <Alert
            withCloseButton
            color="red"
            title="Action failed"
            variant="light"
            onClose={() => {
              setError(null);
            }}
          >
            {error}
          </Alert>
        )}
        {savedMessage === null ? null : (
          <Alert
            withCloseButton
            color="teal"
            title="Saved"
            variant="light"
            onClose={() => {
              setSavedMessage(null);
            }}
          >
            {savedMessage}
          </Alert>
        )}
        <ThresholdsPanel
          busy={isSaving}
          saveLoading={isSaving}
          savedThresholds={savedThresholds}
          thresholds={thresholds}
          onSave={handleSave}
          onThresholdsChange={setThresholds}
          onResetDefaults={() => {
            setThresholds(DEFAULT_THRESHOLDS);
            setSavedMessage(null);
          }}
        />
      </Stack>
    </WorkspaceLayout>
  );
};

export const Route = createFileRoute("/settings")({
  component: SettingsRoutePage,
  loader: async () => getSettingsFn(),
});
