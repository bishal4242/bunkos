import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

const src = fileURLToPath(new URL("./src", import.meta.url));
const shared = {
  resolve: { alias: { "@": src, "server-only": fileURLToPath(new URL("./tests/helpers/server-only.ts", import.meta.url)) } },
};

export default defineConfig({
  test: {
    projects: [
      { ...shared, test: { name: "unit", include: ["tests/unit/**/*.test.ts"], environment: "node" } },
      { ...shared, test: { name: "security", include: ["tests/security/**/*.test.ts"], environment: "node" } },
      {
        ...shared,
        test: {
          name: "integration",
          include: ["tests/integration/**/*.test.ts"],
          environment: "node",
          // Integration tests share one database; run files serially.
          fileParallelism: false,
          setupFiles: ["tests/helpers/integration-setup.ts"],
          testTimeout: 30_000,
        },
      },
    ],
  },
});
