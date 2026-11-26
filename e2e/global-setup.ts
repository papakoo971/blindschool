// E2E 시작 전: 이전 실행이 남긴 테스트 회원·요청 제한·저장 파일을 지운다.
import { existsSync, rmSync } from "node:fs";
import { Client } from "pg";
import { E2E_EMAIL_DOMAIN, E2E_STORAGE_DIR } from "./constants";

export default async function globalSetup() {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  const client = new Client({ connectionString: process.env.TEST_DATABASE_URL });
  await client.connect();
  try {
    await client.query(`delete from admin_audit_log where actor_id in (select id from "user" where email like $1)`, [
      `%@${E2E_EMAIL_DOMAIN}`,
    ]);
    // 회원을 지우면 세션·계정·인증 신청·자격도 함께 지워진다(on delete cascade).
    await client.query(`delete from "user" where email like $1`, [`%@${E2E_EMAIL_DOMAIN}`]);
    await client.query("delete from rate_limit");
    await client.query("delete from verification");
  } finally {
    await client.end();
  }
  rmSync(E2E_STORAGE_DIR, { recursive: true, force: true });
}
