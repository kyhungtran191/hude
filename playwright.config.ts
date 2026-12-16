import { defineConfig } from "@playwright/test";
process.loadEnvFile(".env.local");
export default defineConfig({
  testDir: "e2e", workers: 1, timeout: 180_000, expect: { timeout: 12_000 }, reporter: "list",
  use: { baseURL: "http://localhost:3100", locale: "vi-VN", timezoneId: "Asia/Ho_Chi_Minh", trace: "retain-on-failure", actionTimeout: 12_000 },
  webServer: { command: "npm run start", url: "http://localhost:3100/login", reuseExistingServer: true, timeout: 60_000 },
});
