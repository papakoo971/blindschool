import "server-only";
import { and, asc, count, eq, ilike, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { schools, type School } from "@/db/schema";
import {
  PAGE_SIZE,
  escapeLikePattern,
  type SchoolSearch,
} from "@/lib/school-search";

export type SchoolListItem = Pick<School, "id" | "name" | "region" | "level">;

export type SchoolSearchResult = {
  items: SchoolListItem[];
  total: number;
  pageCount: number;
  page: number;
};

/** 활성 학교만 학교명 순으로 찾는다. 요청한 쪽이 범위를 넘으면 마지막 쪽을 돌려준다. */
export async function searchSchools(
  search: SchoolSearch,
): Promise<SchoolSearchResult> {
  const conditions: SQL[] = [eq(schools.isActive, true)];
  if (search.q) {
    conditions.push(ilike(schools.name, `%${escapeLikePattern(search.q)}%`));
  }
  if (search.region) conditions.push(eq(schools.region, search.region));
  if (search.level) conditions.push(eq(schools.level, search.level));
  const where = and(...conditions);

  const [{ total }] = await db
    .select({ total: count() })
    .from(schools)
    .where(where);
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(search.page, pageCount);

  const items = await db
    .select({
      id: schools.id,
      name: schools.name,
      region: schools.region,
      level: schools.level,
    })
    .from(schools)
    .where(where)
    // 이름 → 지역 → 학교급 순이라 동명 학교가 나란히 나온다.
    .orderBy(asc(schools.name), asc(schools.region), asc(schools.level), asc(schools.id))
    .limit(PAGE_SIZE)
    .offset((page - 1) * PAGE_SIZE);

  return { items, total, pageCount, page };
}

/** 프로필용. 비활성 학교도 돌려주고 화면에서 안내한다. 없으면 null. */
export async function getSchool(id: number): Promise<School | null> {
  if (!Number.isSafeInteger(id) || id < 1 || id > 2_147_483_647) return null;
  const [row] = await db
    .select()
    .from(schools)
    .where(eq(schools.id, id))
    .limit(1);
  return row ?? null;
}

