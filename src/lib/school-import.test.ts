import { existsSync } from "node:fs";
import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import * as schema from "@/db/tables";
import { schoolImports, schools, type NewSchool } from "@/db/schema";
import { applySchoolImport, dedupeSchools, shouldHold } from "./school-import";

describe("shouldHold", () => {
  it("직전 기록이 없으면 보류하지 않는다", () => {
    expect(shouldHold(null, 10)).toBe(false);
  });
  it("0건은 항상 보류한다", () => {
    expect(shouldHold(null, 0)).toBe(true);
    expect(shouldHold(100, 0)).toBe(true);
  });
  it("20%까지 줄어든 것은 반영한다", () => {
    expect(shouldHold(100, 80)).toBe(false);
  });
  it("20% 넘게 줄면 보류한다", () => {
    expect(shouldHold(100, 79)).toBe(true);
  });
  it("늘어난 것은 반영한다", () => {
    expect(shouldHold(100, 150)).toBe(false);
  });
});

describe("dedupeSchools", () => {
  it("같은 출처 식별자는 마지막 것만 남긴다", () => {
    const a = school("A001", "처음");
    const b = school("A001", "나중");
    expect(dedupeSchools([a, b])).toEqual([b]);
  });
});

// ---- 테스트 DB 통합 테스트 ----
// 다른 자료와 섞이지 않도록 전용 출처 코드를 쓰고 앞뒤로 지운다.
const OFFICE = "ITEST";

function school(code: string, name = `학교${code}`): NewSchool {
  return {
    officeCode: OFFICE,
    sourceSchoolCode: code,
    name,
    region: "gumi",
    level: "middle",
    levelSourceName: "중학교",
    address: null,
    homepage: null,
    source: "통합 테스트",
    sourceUpdatedOn: null,
    isActive: true,
  };
}

function schoolsOf(count: number): NewSchool[] {
  return Array.from({ length: count }, (_, i) => school(`C${i}`));
}

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const url = process.env.TEST_DATABASE_URL;

describe.skipIf(!url)("applySchoolImport (테스트 DB)", () => {
  const pool = new Pool({ connectionString: url });
  const db = drizzle({ client: pool, schema });

  async function cleanup() {
    await db.delete(schools).where(eq(schools.officeCode, OFFICE));
    await db.delete(schoolImports).where(eq(schoolImports.officeCode, OFFICE));
  }
  async function activeCount() {
    const rows = await db
      .select({ id: schools.id })
      .from(schools)
      .where(and(eq(schools.officeCode, OFFICE), eq(schools.isActive, true)));
    return rows.length;
  }

  beforeEach(cleanup);
  afterAll(async () => {
    await cleanup();
    await pool.end();
  });

  it("두 번 실행해도 학교 수가 같다", async () => {
    await applySchoolImport(db, OFFICE, schoolsOf(10));
    await applySchoolImport(db, OFFICE, schoolsOf(10));
    expect(await activeCount()).toBe(10);
  });

  it("다시 적재하면 바뀐 이름을 반영한다", async () => {
    await applySchoolImport(db, OFFICE, [school("C0", "옛이름")]);
    await applySchoolImport(db, OFFICE, [school("C0", "새이름")]);
    const [row] = await db
      .select({ name: schools.name })
      .from(schools)
      .where(eq(schools.officeCode, OFFICE));
    expect(row.name).toBe("새이름");
  });

  it("이번 자료에 없는 학교는 지우지 않고 비활성으로 바꾼다", async () => {
    await applySchoolImport(db, OFFICE, schoolsOf(10));
    const result = await applySchoolImport(db, OFFICE, schoolsOf(9));
    expect(result).toMatchObject({ status: "success", deactivated: 1 });
    expect(await activeCount()).toBe(9);
  });

  it("20% 넘게 줄면 아무것도 바꾸지 않고 보류로 기록한다", async () => {
    await applySchoolImport(db, OFFICE, schoolsOf(10));
    const result = await applySchoolImport(db, OFFICE, schoolsOf(7));
    expect(result.status).toBe("held");
    expect(await activeCount()).toBe(10);
    const logs = await db
      .select({ status: schoolImports.status })
      .from(schoolImports)
      .where(eq(schoolImports.officeCode, OFFICE))
      .orderBy(schoolImports.id);
    expect(logs.map((l) => l.status)).toEqual(["success", "held"]);
  });
});
