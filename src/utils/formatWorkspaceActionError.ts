const readMessage = (error: unknown): string | null => {
  if (typeof error === "string" && error.trim().length > 0) {
    return error.trim();
  }

  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message.trim();
  }

  if (
    typeof error === "object" &&
    error !== null &&
    "message" in error &&
    typeof error.message === "string" &&
    error.message.trim().length > 0
  ) {
    return error.message.trim();
  }

  return null;
};

const readMissingHeaders = (error: unknown): string[] => {
  if (
    typeof error !== "object" ||
    error === null ||
    !("missingHeaders" in error)
  ) {
    return [];
  }

  if (!Array.isArray(error.missingHeaders)) {
    return [];
  }

  return error.missingHeaders.filter(
    (header): header is string =>
      typeof header === "string" && header.trim().length > 0,
  );
};

export const formatWorkspaceActionError = (error: unknown): string => {
  const missingHeaders = readMissingHeaders(error);
  const message = readMessage(error);

  if (missingHeaders.length > 0) {
    const listed = missingHeaders.join(", ");

    if (message?.includes(listed)) {
      return message;
    }

    return `CSV is missing required headers: ${listed}.`;
  }

  return message ?? "The request failed. Try again.";
};
