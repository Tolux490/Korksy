import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts", "src/**/*.test.ts", "mobile/src/**/*.test.ts"],
    // każdy plik testów bazy stawia własny PGlite (~1-2 s)
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
