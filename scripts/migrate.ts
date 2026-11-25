// 사용법: npm run db:migrate         (개발 DB)
//         npm run db:migrate -- --test (테스트 DB)
import { existsSync } from "node:fs";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const useTest = process.argv.includes("--test");
const url = useTest ? process.env.TEST_DATABASE_URL : process.env.DATABASE_URL;
if (!url) {
  console.error(`${useTest ? "TEST_DATABASE_URL" : "DATABASE_URL"}이 없습니다.`);
  process.exit(1);
}

async function main(connectionString: string) {
  const pool = new Pool({ connectionString });
  try {
    await migrate(drizzle({ client: pool }), { migrationsFolder: "./drizzle" });
    console.log(`마이그레이션 완료: ${new URL(connectionString).pathname.slice(1)}`);
  } finally {
    await pool.end();
  }
}

main(url).catch((err) => {
  console.error(err);
  process.exit(1);
});
