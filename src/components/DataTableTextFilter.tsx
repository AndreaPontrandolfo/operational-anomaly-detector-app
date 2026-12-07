import type { ReactElement } from "react";
import { ActionIcon, Button, Group, Stack, TextInput } from "@mantine/core";
import { IconSearch, IconX } from "@tabler/icons-react";

interface DataTableTextFilterProps {
  readonly label: string;
  readonly onChange: (value: string) => void;
  readonly onClear: () => void;
  readonly placeholder: string;
  readonly value: string;
}

export const DataTableTextFilter = ({
  label,
  onChange,
  onClear,
  placeholder,
  value,
}: DataTableTextFilterProps): ReactElement => {
  return (
    <Stack gap="sm">
      <TextInput
        label={label}
        leftSection={<IconSearch size={16} />}
        placeholder={placeholder}
        value={value}
        rightSection={
          value.trim() === "" ? undefined : (
            <ActionIcon
              aria-label="Clear filter"
              color="gray"
              size="sm"
              variant="subtle"
              onClick={onClear}
            >
              <IconX size={16} />
            </ActionIcon>
          )
        }
        onChange={(event) => {
          onChange(event.currentTarget.value);
        }}
      />
      <Group justify="flex-end">
        <Button size="xs" variant="light" onClick={onClear}>
          Clear
        </Button>
      </Group>
    </Stack>
  );
};
