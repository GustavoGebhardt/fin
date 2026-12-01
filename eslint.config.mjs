import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
  // Fronteiras das camadas (hexagonal): quem pode importar o quê.
  {
    // Domínio é PURO: sem IO, sem banco, sem app.
    files: ["src/domain/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { group: ["@/db/*", "@/server/*", "@/app/*", "@/lib/*"],
              message: "src/domain é puro — não importa infraestrutura nem aplicação." },
          ],
        },
      ],
    },
  },
  {
    // UI/actions falam com a camada de aplicação (@/server) e domínio,
    // nunca com o banco direto.
    files: ["src/app/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            { group: ["@/db/*"],
              message: "src/app não acessa o banco direto — use um caso de uso em @/server." },
          ],
        },
      ],
    },
  },
]);

export default eslintConfig;
