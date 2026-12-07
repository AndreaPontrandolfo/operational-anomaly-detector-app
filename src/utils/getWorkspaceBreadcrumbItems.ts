export interface WorkspaceBreadcrumbItem {
  label: string;
  to?: string;
}

interface GetWorkspaceBreadcrumbItemsInput {
  anomalyId?: string | undefined;
  routeId: string;
  runId: string | undefined;
}

const homeCrumb: WorkspaceBreadcrumbItem = {
  label: "Home",
  to: "/",
};

const historyCrumb: WorkspaceBreadcrumbItem = {
  label: "History",
  to: "/history",
};

export const getWorkspaceBreadcrumbItems = ({
  anomalyId,
  routeId,
  runId,
}: GetWorkspaceBreadcrumbItemsInput): WorkspaceBreadcrumbItem[] | null => {
  if (routeId === "/") {
    return [{ label: "Home" }];
  }

  if (routeId === "/new-analysis") {
    return [homeCrumb, { label: "New Analysis" }];
  }

  if (routeId === "/history") {
    return [homeCrumb, { label: "History" }];
  }

  if (routeId === "/settings") {
    return [homeCrumb, { label: "Settings" }];
  }

  if (runId === undefined) {
    return null;
  }

  if (routeId === "/runs/$runId") {
    return [homeCrumb, historyCrumb, { label: runId }];
  }

  if (
    (routeId === "/runs_/$runId/anomalies/$anomalyId" ||
      routeId === "/runs/$runId/anomalies/$anomalyId") &&
    anomalyId !== undefined
  ) {
    return [
      homeCrumb,
      historyCrumb,
      { label: runId, to: `/runs/${runId}` },
      { label: anomalyId },
    ];
  }

  return null;
};
