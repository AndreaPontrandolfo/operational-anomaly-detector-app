import { availableParallelism } from "node:os";
import { codeInspectorPlugin } from "code-inspector-plugin";
import { nitro } from "nitro/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";

export default {
  plugins: [
    tanstackStart({
      spa: { enabled: true },
      // Sandboxed/containerized builds can report os.cpus().length === 0, so force a positive prerender concurrency.
      prerender: { concurrency: Math.max(1, availableParallelism()) },
    }),
    nitro(),
    codeInspectorPlugin({
      bundler: "vite",
      hideConsole: true,
    }),
    react({ compiler: true }),
  ],
  resolve: {
    tsconfigPaths: true,
  },
  server: {
    open: process.env.PLAYWRIGHT !== "true",
  },
};
