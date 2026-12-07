import type { ReactElement } from "react";
import { Anchor, Breadcrumbs, Text } from "@mantine/core";
import { IconChevronRight } from "@tabler/icons-react";
import { Link, useMatches, useParams } from "@tanstack/react-router";
import { getWorkspaceBreadcrumbItems } from "@/utils/getWorkspaceBreadcrumbItems";

export const WorkspaceBreadcrumbs = (): ReactElement | null => {
  const matches = useMatches();
  const { runId } = useParams({ strict: false });
  const routeId = matches.at(-1)?.routeId;
  const breadcrumbItems =
    routeId === undefined
      ? null
      : getWorkspaceBreadcrumbItems({ routeId, runId });

  if (breadcrumbItems === null) {
    return null;
  }

  return (
    <Breadcrumbs
      mb="lg"
      separator={<IconChevronRight aria-hidden size={14} />}
    >
      {breadcrumbItems.map((item, itemIndex) => {
        const isCurrentPage = itemIndex === breadcrumbItems.length - 1;
        const itemKey =
          item.to === undefined ? item.label : `${item.to}-${item.label}`;

        if (isCurrentPage || item.to === undefined) {
          return (
            <Text key={itemKey} size="sm">
              {item.label}
            </Text>
          );
        }

        return (
          <Anchor key={itemKey} component={Link} size="sm" to={item.to}>
            {item.label}
          </Anchor>
        );
      })}
    </Breadcrumbs>
  );
};
