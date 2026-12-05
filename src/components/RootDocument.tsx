import type { ReactElement, ReactNode } from "react";
import { ColorSchemeScript, mantineHtmlProps } from "@mantine/core";
import { HeadContent, Scripts } from "@tanstack/react-router";

interface InlineInterface {
  children: ReactNode;
}
export const RootDocument = ({ children }: InlineInterface): ReactElement => {
  return (
    <html lang="en" {...mantineHtmlProps}>
      <head>
        <ColorSchemeScript />
        <meta charSet="utf-8" />
        <meta content="width=device-width, initial-scale=1" name="viewport" />
        <title>Operational Anomaly Assistant</title>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
};
