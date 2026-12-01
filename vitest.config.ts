import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    // Domínio puro + parsers de ingestão (também puros).
    include: ["src/domain/**/*.test.ts", "src/ingestion/**/*.test.ts", "src/lib/*.test.ts"],
  },
});
