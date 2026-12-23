import { defineConfig, devices } from "@playwright/test";
import { cookieChoiceKey, cookieChoiceVersion } from "../../src/lib/cookie-choice.ts";

const port = process.env.VIP_BOAT_AUDIT_PORT || "4395";
const baseURL = `http://127.0.0.1:${port}`;
const desktop = { width: 1440, height: 900 };
const mobile = { width: 320, height: 740 };
const profiles = [
  ["Chromium desktop", "Desktop Chrome", desktop],
  ["Chromium mobile", "Pixel 7", mobile],
  ["WebKit desktop", "Desktop Safari", desktop],
  ["WebKit mobile", "iPhone 13", mobile],
  ["WebKit tablet", "iPad Mini", { width: 768, height: 1024 }],
];

export default defineConfig({
  testDir: ".",
  outputDir: "../../test-results",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  workers: 2,
  use: {
    baseURL, locale: "ru-RU", contextOptions: { reducedMotion: "reduce" },
    storageState: {
      cookies: [],
      origins: [{ origin: baseURL, localStorage: [{
        name: cookieChoiceKey,
        value: JSON.stringify({ necessary: true, analytics: false, savedAt: new Date().toISOString(), version: cookieChoiceVersion }),
      }] }],
    },
    screenshot: "only-on-failure", trace: "retain-on-failure",
  },
  webServer: {
    command: "node server.js",
    cwd: process.env.VIP_BOAT_LAYOUT_DIR,
    env: { HOSTNAME: "127.0.0.1", PORT: port },
    url: baseURL + "/robots.txt",
    timeout: 120_000,
    reuseExistingServer: false,
  },
  projects: [
    { name: "admin setup", testMatch: "seed.setup.mjs", use: { trace: "off" } },
    ...profiles.map(([name, device, viewport]) => ({
      name, testMatch: "*.spec.mjs", dependencies: ["admin setup"],
      use: { ...devices[device], viewport, deviceScaleFactor: 1 },
    })),
  ],
});
