import { defineConfig } from "@playwright/test";

const port = process.env.SKILLDEX_TEST_PORT ?? "4386";
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "./tests",
  workers: 1,
  use: {
    baseURL,
    browserName: "chromium",
    ...(process.env.SKILLDEX_BROWSER_CHANNEL ? { channel: process.env.SKILLDEX_BROWSER_CHANNEL } : {}),
  },
});
