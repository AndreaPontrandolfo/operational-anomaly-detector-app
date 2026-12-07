export interface WorkspaceBreadcrumbItem {
  label: string;
  to?: string;
}

interface GetWorkspaceBreadcrumbItemsInput {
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
  routeId,
  runId,
}: GetWorkspaceBreadcrumbItemsInput): WorkspaceBreadcrumbItem[] | null => {
  if (routeId === "/") {
    return [{ label: "Home" }];
  }

  if (routeId === "/history") {
    return [homeCrumb, { label: "History" }];
  }

  if (runId === undefined) {
    return null;
  }

  if (routeId === "/runs/$runId/") {
    return [homeCrumb, historyCrumb, { label: runId }];
  }

  if (routeId === "/runs/$runId/thresholds") {
    return [
      homeCrumb,
      historyCrumb,
      { label: runId, to: `/runs/${encodeURIComponent(runId)}` },
      { label: "Rule Thresholds" },
    ];
  }

  return null;
};
