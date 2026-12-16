import { defineConfig } from "vitest/config";
import { loadEnvFile } from "node:process";
try { loadEnvFile(".env.local"); } catch {}
export default defineConfig({
  resolve: { alias: { "@": new URL("./src", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1") } },
  test: { include: ["tests/**/*.test.ts"], fileParallelism: false, testTimeout: 20000, hookTimeout: 30000 },
});
