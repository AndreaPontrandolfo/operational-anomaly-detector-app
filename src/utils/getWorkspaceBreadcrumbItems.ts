export interface WorkspaceBreadcrumbItem {
  label: string;
  to?: string;
}

interface GetWorkspaceBreadcrumbItemsInput {
  routeId: string;
  runId: string | undefined;
}

const homeCrumb: WorkspaceBreadcrumbItem = {
  label: "Overview",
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
    return [{ label: "Overview" }];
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

  return null;
};
