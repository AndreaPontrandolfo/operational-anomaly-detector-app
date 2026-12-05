import type { PropsWithChildren, ReactElement } from "react";
import { ErrorBoundary } from "react-error-boundary";
import { RootRenderErrorFallback } from "@/components/RootRenderErrorFallback";

export const AppErrorBoundary = ({
  children,
}: PropsWithChildren): ReactElement => {
  return (
    <ErrorBoundary FallbackComponent={RootRenderErrorFallback}>
      {children}
    </ErrorBoundary>
  );
};
