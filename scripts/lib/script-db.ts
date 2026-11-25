// Next 서버 밖에서 도는 스크립트용 DB 연결. --test를 주면 테스트 DB를 쓴다.
import { existsSync } from "node:fs";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "../../src/db/schema";

export function openScriptDb(argv = process.argv) {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  const useTest = argv.includes("--test");
  const key = useTest ? "TEST_DATABASE_URL" : "DATABASE_URL";
  const url = process.env[key];
  if (!url) throw new Error(`${key}이 없습니다. .env.local을 확인하세요.`);
  const pool = new Pool({ connectionString: url });
  return {
    db: drizzle({ client: pool, schema }),
    dbName: new URL(url).pathname.slice(1),
    close: () => pool.end(),
  };
}
