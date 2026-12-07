import { type ReactElement, useState } from "react";
import { Badge, Button, Group } from "@mantine/core";

interface AnomalyBadgeListProps {
  anomalyIds: readonly string[];
  maxVisible?: number;
  onSelectAnomaly: (anomalyId: string) => void;
}

const defaultMaxVisible = 5;

export const AnomalyBadgeList = ({
  anomalyIds,
  maxVisible = defaultMaxVisible,
  onSelectAnomaly,
}: AnomalyBadgeListProps): ReactElement | null => {
  const [isExpanded, setIsExpanded] = useState(false);

  if (anomalyIds.length === 0) {
    return null;
  }

  const hiddenCount = anomalyIds.length - maxVisible;
  const visibleIds =
    isExpanded || hiddenCount <= 0
      ? anomalyIds
      : anomalyIds.slice(0, maxVisible);

  return (
    <Group gap={6}>
      {visibleIds.map((anomalyId) => {
        return (
          <Badge
            key={anomalyId}
            color="blue"
            component="button"
            style={{ cursor: "pointer" }}
            type="button"
            variant="light"
            onClick={() => {
              onSelectAnomaly(anomalyId);
            }}
          >
            {anomalyId}
          </Badge>
        );
      })}
      {hiddenCount > 0 ? (
        <Button
          px={6}
          size="compact-xs"
          variant="subtle"
          onClick={() => {
            setIsExpanded((current) => !current);
          }}
        >
          {isExpanded ? "Show less" : `+${String(hiddenCount)} more`}
        </Button>
      ) : null}
    </Group>
  );
};
