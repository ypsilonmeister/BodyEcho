import { defineConfig, devices } from "@playwright/test";

const url = "http://localhost:4319/BodyEcho/";

// Browser tests run against the production build: `npm run build` first.
export default defineConfig({
  testDir: "e2e",
  // Not *.spec.ts, so that Vitest does not pick these up.
  testMatch: "**/*.e2e.ts",
  workers: 1,
  timeout: 180_000,
  use: {
    ...devices["Desktop Chrome"],
    viewport: { width: 800, height: 600 },
    baseURL: url,
    launchOptions: {
      // Pose inference on the page's main thread is what slows a headless run
      // down: keep the fake camera at 1 fps and skip software WebGL.
      args: [
        "--use-fake-device-for-media-stream=fps=1",
        "--use-fake-ui-for-media-stream",
        "--disable-3d-apis",
      ],
    },
  },
  webServer: {
    command: "npm run preview -- --port 4319 --strictPort",
    url,
    reuseExistingServer: false,
  },
});
