import type { ReactElement } from "react";
import { Container, Title } from "@mantine/core";
import { createFileRoute } from "@tanstack/react-router";

const IndexPage = (): ReactElement => {
  return (
    <Container py="xl" size="lg">
      <Title order={1}>Operational Anomaly Assistant</Title>
    </Container>
  );
};

export const Route = createFileRoute("/")({
  component: IndexPage,
});
