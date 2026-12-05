import type { ReactElement } from "react";
import type { FallbackProps } from "react-error-boundary";
import { Alert, Button, Container, Stack, Text } from "@mantine/core";

const getErrorMessage = (error: unknown): string | null => {
  if (error instanceof Error) {
    return error.message;
  }

  if (typeof error === "string") {
    return error;
  }

  if (
    typeof error === "object" &&
    error !== null &&
    "message" in error &&
    typeof error.message === "string"
  ) {
    return error.message;
  }

  return null;
};

export const RootRenderErrorFallback = ({
  error,
}: FallbackProps): ReactElement => {
  return (
    <Container py="xl" size="sm">
      <Alert color="red" title="Something went wrong" variant="light">
        <Stack gap="md">
          <Text>{getErrorMessage(error) ?? "Unknown error"}</Text>
          <Button
            variant="outline"
            onClick={() => {
              window.location.reload();
            }}
          >
            Reload page
          </Button>
        </Stack>
      </Alert>
    </Container>
  );
};
