import path from "node:path";

import { defineConfig } from "vitest/config";

// Node-environment unit tests for dependency-free logic (e.g. the consent gate).
// Mirrors the tsconfig "@/*" path alias so tests import the same modules the app
// does. Native/Expo screens are intentionally out of scope here.
export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
