import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  use: {
    baseURL: "http://127.0.0.1:5176",
    browserName: "chromium",
    headless: true
  },
  reporter: "list",
  workers: 1
});
