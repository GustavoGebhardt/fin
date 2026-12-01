import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // server-only não existe em ambiente de teste.
      "server-only": fileURLToPath(
        new URL("./src/lib/__tests__/server-only-mock.ts", import.meta.url),
      ),
    },
  },
  test: {
    environment: "node",
    include: ["src/lib/__tests__/**/*.test.ts"],
    globalSetup: ["./src/lib/__tests__/global-setup.ts"],
    hookTimeout: 30_000,
    testTimeout: 30_000,
    pool: "forks",
    // Um único arquivo SQLite compartilhado: arquivos em paralelo apagariam os
    // dados um do outro.
    fileParallelism: false,
  },
});
