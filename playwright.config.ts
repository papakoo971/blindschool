import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";
import { BASE_URL, BROKEN_DB_BASE_URL, E2E_STORAGE_DIR } from "./e2e/constants";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const testDbUrl = process.env.TEST_DATABASE_URL;
if (!testDbUrl) throw new Error("TEST_DATABASE_URL이 없습니다. .env.local을 확인하세요.");

// 테스트는 `npm run test:e2e`로 돈다. 그 스크립트가 먼저 빌드하고 테스트 DB에 샘플을 넣는다.
// 서버 두 개를 띄운다.
// - 3100: 테스트 DB에 연결한 정상 서버
// - 3101: 일부러 닿지 않는 DB 주소를 준 서버. 조회 실패 화면(AC-7)을 확인한다.
// 두 서버 모두 운영 빌드이므로, 테스트에서만 자동 가입 방지 없이 뜨도록 ALLOW_NO_CAPTCHA를 준다.
const serverEnv = {
  ALLOW_NO_CAPTCHA: "1",
  MAIL_TRANSPORT: "dev",
  STORAGE_DIR: E2E_STORAGE_DIR,
  TURNSTILE_SITE_KEY: "",
  TURNSTILE_SECRET_KEY: "",
};

export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  // 여러 테스트가 동시에 PDF 심사를 돌리면 서버 응답이 느려진다.
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  use: {
    baseURL: BASE_URL,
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
      url: BASE_URL,
      reuseExistingServer: false,
      env: { ...serverEnv, DATABASE_URL: testDbUrl, BETTER_AUTH_URL: BASE_URL },
      timeout: 60_000,
    },
    {
      command: "npx next start -p 3101 -H 127.0.0.1",
      url: BROKEN_DB_BASE_URL,
      reuseExistingServer: false,
      // 5 포트에는 아무것도 없으므로 연결이 곧바로 거부된다.
      env: {
        ...serverEnv,
        DATABASE_URL: "postgresql://nobody:nothing@127.0.0.1:5/none",
        BETTER_AUTH_URL: BROKEN_DB_BASE_URL,
      },
      timeout: 60_000,
    },
  ],
});
