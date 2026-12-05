import "@mantine/core/styles.layer.css";
import "@mantine/charts/styles.layer.css";
import "@mantine/dropzone/styles.layer.css";
import "mantine-datatable/styles.layer.css";
import "@/styles.css";
import type { ReactElement } from "react";
import { MantineProvider } from "@mantine/core";
import { createRootRoute, Outlet } from "@tanstack/react-router";
import { AppErrorBoundary } from "@/components/AppErrorBoundary";
import { RootDocument } from "@/components/RootDocument";

const RootComponent = (): ReactElement => {
  return (
    <RootDocument>
      <MantineProvider defaultColorScheme="light">
        <AppErrorBoundary>
          <Outlet />
        </AppErrorBoundary>
      </MantineProvider>
    </RootDocument>
  );
};

export const Route = createRootRoute({
  component: RootComponent,
});
