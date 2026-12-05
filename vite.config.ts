import { nitro } from "nitro/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";

export default {
  plugins: [
    tanstackStart({
      spa: { enabled: true },
      // TanStack Start 1.170.x can hang after prerendering the generated SPA shell.
      prerender: { filter: () => false },
    }),
    nitro(),
    react({ compiler: true }),
  ],
  resolve: {
    tsconfigPaths: true,
  },
};
