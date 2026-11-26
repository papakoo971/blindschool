import { existsSync } from "node:fs";
import { defineConfig } from "drizzle-kit";

// drizzle-kit은 .env.local을 스스로 읽지 않는다.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

export default defineConfig({
  dialect: "postgresql",
  schema: ["./src/db/schema.ts", "./src/db/auth-schema.ts", "./src/db/teacher-schema.ts", "./src/db/community-schema.ts", "./src/db/moderation-schema.ts"],
  out: "./drizzle",
  dbCredentials: { url: process.env.DATABASE_URL! },
  strict: true,
});
