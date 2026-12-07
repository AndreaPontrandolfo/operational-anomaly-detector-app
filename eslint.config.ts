import sheriffConfig from "eslint-config-sheriff";
import eslintPluginZod from "eslint-plugin-zod";
import importAliasPlugin from "@limegrass/eslint-plugin-import-alias";
import pluginRouter from "@tanstack/eslint-plugin-router";

export default [
  {
    ignores: [
      "./src/routeTree.gen.ts",
      "dist/**",
      ".output/**",
      ".tanstack/**",
      ".nitro/**",
      "playwright-report/**",
      "test-results/**",
    ],
  },
  ...sheriffConfig({
    react: true,
    lodash: false,
    remeda: false,
    next: false,
    astro: false,
    playwright: true,
    storybook: false,
    jest: false,
    vitest: true,
    tsconfigRootDir: import.meta.dirname,
    pathsOverrides: {
      playwrightTests: ["e2e/**/*.ts"],
      tests: ["src/**/*.test.ts"],
    },
  }),
  eslintPluginZod.configs.strict,
  eslintPluginZod.configs.stylistic,
  ...pluginRouter.configs["flat/recommended"],
  {
    files: ["src/**/*.{ts,tsx}"],
    plugins: {
      "@limegrass/import-alias": importAliasPlugin,
    },
    rules: {
      "@limegrass/import-alias/import-alias": [
        2,
        {
          relativeImportOverrides: [{ path: ".", depth: 0 }],
        },
      ],
    },
  },
  {
    files: ["src/router.tsx"],
    rules: {
      "@typescript-eslint/explicit-module-boundary-types": "off",
    },
  },
];
