// 학교 자료를 DB에 반영한다. 나이스 적재와 샘플 자료 넣기가 함께 쓴다.
// DB 연결은 호출하는 쪽이 넘긴다(스크립트는 Next 서버 밖에서 돈다).
import { and, desc, eq, notInArray, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import * as schema from "@/db/tables";
import { schoolImports, schools, type NewSchool } from "@/db/schema";

export type Db = NodePgDatabase<typeof schema>;

/** 직전 성공 대비 이 비율보다 많이 줄면 반영하지 않는다. */
export const MAX_DROP_RATIO = 0.2;

/** 적재량이 비정상적으로 줄었는지 판단한다. 직전 기록이 없으면 보류하지 않는다. */
export function shouldHold(
  previousCount: number | null,
  newCount: number,
): boolean {
  if (newCount === 0) return true;
  if (previousCount === null || previousCount === 0) return false;
  return newCount < previousCount * (1 - MAX_DROP_RATIO);
}

/** 같은 출처 식별자가 두 번 나오면 마지막 것만 남긴다. */
export function dedupeSchools(rows: NewSchool[]): NewSchool[] {
  const byKey = new Map<string, NewSchool>();
  for (const row of rows) {
    byKey.set(`${row.officeCode}:${row.sourceSchoolCode}`, row);
  }
  return [...byKey.values()];
}

export type ImportResult = {
  status: "success" | "held";
  fetched: number;
  upserted: number;
  deactivated: number;
  message: string;
};

/**
 * 한 출처(officeCode)의 학교를 통째로 반영한다.
 * - (교육청 코드, 학교 코드)로 갱신해 다시 실행해도 중복이 생기지 않는다.
 * - 이번 자료에 없는 같은 출처 학교는 지우지 않고 비활성으로 바꾼다.
 * - 적재량이 직전 성공보다 크게 줄면 아무것도 바꾸지 않고 보류로 기록한다.
 */
export async function applySchoolImport(
  db: Db,
  officeCode: string,
  fetchedRows: NewSchool[],
): Promise<ImportResult> {
  const rows = dedupeSchools(fetchedRows);
  const startedAt = new Date();

  const [last] = await db
    .select({ count: schoolImports.upsertedCount })
    .from(schoolImports)
    .where(
      and(
        eq(schoolImports.status, "success"),
        eq(schoolImports.officeCode, officeCode),
      ),
    )
    .orderBy(desc(schoolImports.startedAt))
    .limit(1);
  const previous = last?.count ?? null;

  if (shouldHold(previous, rows.length)) {
    const message = `적재량 ${rows.length}건이 직전 성공 ${previous ?? 0}건보다 크게 적어 반영을 보류했습니다.`;
    await db.insert(schoolImports).values({
      officeCode,
      startedAt,
      finishedAt: new Date(),
      status: "held",
      fetchedCount: fetchedRows.length,
      message,
    });
    return {
      status: "held",
      fetched: fetchedRows.length,
      upserted: 0,
      deactivated: 0,
      message,
    };
  }

  return db.transaction(async (tx) => {
    const now = new Date();
    await tx
      .insert(schools)
      .values(rows.map((r) => ({ ...r, lastImportedAt: now, isActive: r.isActive ?? true })))
      .onConflictDoUpdate({
        target: [schools.officeCode, schools.sourceSchoolCode],
        set: {
          name: sql`excluded.name`,
          region: sql`excluded.region`,
          level: sql`excluded.level`,
          levelSourceName: sql`excluded.level_source_name`,
          address: sql`excluded.address`,
          homepage: sql`excluded.homepage`,
          source: sql`excluded.source`,
          sourceUpdatedOn: sql`excluded.source_updated_on`,
          lastImportedAt: sql`excluded.last_imported_at`,
          isActive: sql`excluded.is_active`,
        },
      });

    const deactivated = await tx
      .update(schools)
      .set({ isActive: false })
      .where(
        and(
          eq(schools.officeCode, officeCode),
          eq(schools.isActive, true),
          notInArray(
            schools.sourceSchoolCode,
            rows.map((r) => r.sourceSchoolCode),
          ),
        ),
      )
      .returning({ id: schools.id });

    const message = `${rows.length}건 반영, ${deactivated.length}건 비활성 처리`;
    await tx.insert(schoolImports).values({
      officeCode,
      startedAt,
      finishedAt: new Date(),
      status: "success",
      fetchedCount: fetchedRows.length,
      upsertedCount: rows.length,
      deactivatedCount: deactivated.length,
      message,
    });
    return {
      status: "success" as const,
      fetched: fetchedRows.length,
      upserted: rows.length,
      deactivated: deactivated.length,
      message,
    };
  });
}

/** 실패한 실행을 기록한다. 기존 학교 자료는 건드리지 않는다. */
export async function recordImportFailure(
  db: Db,
  officeCode: string,
  startedAt: Date,
  error: unknown,
): Promise<void> {
  await db.insert(schoolImports).values({
    officeCode,
    startedAt,
    finishedAt: new Date(),
    status: "failed",
    message: error instanceof Error ? error.message : String(error),
  });
}
