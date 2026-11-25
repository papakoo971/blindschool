import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";
import { BROKEN_DB_BASE_URL } from "./e2e/constants";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const testDbUrl = process.env.TEST_DATABASE_URL;
if (!testDbUrl) throw new Error("TEST_DATABASE_URL이 없습니다. .env.local을 확인하세요.");

// 테스트는 `npm run test:e2e`로 돈다. 그 스크립트가 먼저 빌드하고 테스트 DB에 샘플을 넣는다.
// 서버 두 개를 띄운다.
// - 3100: 테스트 DB에 연결한 정상 서버
// - 3101: 일부러 닿지 않는 DB 주소를 준 서버. 조회 실패 화면(AC-7)을 확인한다.

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: "http://127.0.0.1:3100",
    locale: "ko-KR",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] }, testIgnore: /mobile\.spec\.ts/ },
    {
      name: "mobile",
      use: { ...devices["Desktop Chrome"], viewport: { width: 360, height: 740 }, isMobile: false },
      testMatch: /mobile\.spec\.ts/,
    },
  ],
  webServer: [
    {
      command: "npx next start -p 3100 -H 127.0.0.1",
      url: "http://127.0.0.1:3100",
      reuseExistingServer: false,
      env: { DATABASE_URL: testDbUrl },
      timeout: 60_000,
    },
    {
      command: "npx next start -p 3101 -H 127.0.0.1",
      url: BROKEN_DB_BASE_URL,
      reuseExistingServer: false,
      // 5 포트에는 아무것도 없으므로 연결이 곧바로 거부된다.
      env: { DATABASE_URL: "postgresql://nobody:nothing@127.0.0.1:5/none" },
      timeout: 60_000,
    },
  ],
});
