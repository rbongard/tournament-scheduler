import { defineConfig } from "vitest/config";
import { fileURLToPath } from "url";

// Opt-in DB-backed tests (require a reachable DATABASE_URL). Run with:
//   pnpm test:integration
export default defineConfig({
  // Email templates are .tsx; use the automatic JSX runtime so they render
  // (they're suppressed at send time, but the element is still constructed).
  esbuild: { jsx: "automatic" },
  test: {
    environment: "node",
    include: ["src/**/*.itest.ts"],
    setupFiles: ["./vitest.integration.setup.ts"],
    testTimeout: 30_000,
    fileParallelism: false,
  },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
});
